// 原理圖鑑｜曳引機第 2 章（引擎）的精細引擎模型：Fiat 605 直列 4 缸柴油（82 × 90 mm、1,901 cm³、預燃室）
// 12/11 使用者要求：引擎章節要看到活塞環、氣門彈簧等細節；整車畫面沿用簡化模型（檔案小、載入快）。
// 這個模組只在讀者進入第 2 章時由 tractor-lab.js 動態載入（import()），建好後和簡化引擎在同一位置交叉淡入淡出。
//
// 尺寸：依 82 × 90 mm、連桿 150 mm（估計值）建立，再乘上 100/82（≈ 1.22）放進 3D 缸體。
// 3D 缸體沿用外觀模型（Fiat / Someca 640，比 311R 大一號），簡化引擎原本也用同一個放大比例（tractor-lab.js GEO），
// 所以曲軸中心、缸體頂面、凸輪軸、搖臂軸的位置都和簡化引擎相同，只是零件做得更完整。
// 標「估計值」的尺寸：活塞壓縮高度、環槽位置、軸頸與曲柄銷直徑、氣門頭直徑、彈簧尺寸、正時齒輪齒數等（原廠未公開，依同級柴油引擎常見比例）。
//
// 運動：沿用 tractor-lab.js 的曲軸角（ts.theta）、氣門正時 VT（2.2 滑桿會改）、點火順序 1-3-4-2（OFF）。
// 和簡化引擎的差別：凸輪軸由正時齒輪直接帶動，轉向和曲軸相反（簡化引擎是同向）；氣門升程用真實值（簡化引擎放大 2 倍）。
// 12/22 CAD：零件外形改用 3D Builds 建的 CAD 幾何（js/data/engine-cad.js，由 tr-cad.js loadEngine() 解碼，c.eng 傳入）；位置、相位、升程沿用本檔的尺寸。
//   資料載入失敗時 c.eng 是 null，本檔的程序幾何（各段 else）照樣可用。凸輪仍由本檔產生（正時滑桿要即時重算，輪廓見 cam-lobe.js）。
// 零件點選：每個網格在 userData 標 pid（mach-parts.js 的零件群組）與 sub（專屬零件名稱），由 tractor-lab.js 的 pkClassify 讀取。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { weld, merged, sliceZ } from './tr-cad.js?v=1490';
import { makeLobeOne } from './cam-lobe.js?v=1490';

// c：tractor-lab.js 提供的環境（見 engDetailCtx）
export function buildEngineDetail(c) {
  const { M, P, toon, CR, CYL_X, DECK, HEAD_TOP, CAM, ROCK, FLY_X, FLY_R, PIN, OFF, VT, UNIT } = c;
  const D2R = Math.PI / 180, TAU = Math.PI * 2;
  const KS = 100 / 82, u = mm => mm * KS / 1000 / UNIT;                   // 實物 mm → 場景單位（放大 1.22 倍放進缸體）
  const V2 = (x, y) => new THREE.Vector2(x, y), V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const cylX = (r, len, seg = 24) => new THREE.CylinderGeometry(r, r, len, seg).rotateZ(Math.PI / 2);
  const lathe = (pts, seg = 32) => new THREE.LatheGeometry(pts.map(([r, y]) => V2(r, y)), seg);
  const DS = col => toon(col, { side: THREE.DoubleSide });
  const tag = (m, pid, sub) => { m.userData.pid = pid; m.userData.sub = sub; return m; };
  const mk = (geo, col, sys, pid, sub, opt) => tag(M(geo, col, sys, opt), pid, sub);
  // 合併幾何：有的有索引（圓柱、方塊）、有的沒有（擠出），混在一起時全部轉成無索引
  const mg = list => { const ni = list.some(g => !g.index); return mergeGeometries(ni ? list.map(g => g.index ? g.toNonIndexed() : g) : list); };

  // CAD 零件：names 可以是多件（合併成一個網格）；描邊幾何同一份零件只焊接一次
  const E = c.eng || null, hulls = new Map(), joins = new Map();
  const hullOf = g => { let h = hulls.get(g); if (!h) hulls.set(g, h = weld(g)); return h; };
  const cg = names => { const L = [].concat(names).map(n => E.geometry(n)); if (L.length === 1) return L[0]; const k = L.map(g => g.uuid).join(); if (!joins.has(k)) joins.set(k, merged(L)); return joins.get(k); };
  const cm = (names, col, sys, pid, sub, opt = {}) => { const g = cg(names); return mk(g, col, sys, pid, sub, opt.outline === false ? opt : { ...opt, hull: opt.hull || hullOf(g) }); };

  // 換幾何（平衡重、凸輪）：描邊與選取時疊上的黃色層（mach-pick.js pkOv）一起換
  const swapGeo = (m, geo, hull) => { m.geometry = geo; const h = m.children.find(o => o.isMesh && o !== m.userData.pkOv); if (h && hull) h.geometry = hull; if (m.userData.pkOv) m.userData.pkOv.geometry = geo; };

  // ---------- 主要尺寸（場景單位） ----------
  const R = u(45), L0 = u(150);                                   // 曲柄半徑、連桿長（估計值）
  const RB = u(41), RP = u(40.7);                                 // 缸徑半徑、活塞半徑（間隙 0.3 mm，估計值）
  const hc = rc => u(90 / (rc - 1));                              // 燃燒室容積換算成活塞頂上方的高度（實機大部分容積在預燃室裡）
  const CH = DECK - hc(21) - CR.y - R - L0;                       // 活塞銷中心到活塞頂（壓縮高度）：壓縮比 21 時上死點活塞頂到缸體頂面剛好是燃燒室高度（約 33 mm，估計值）
  const PITCH = CYL_X[0] - CYL_X[1];                              // 缸距（場景單位 0.73 ≈ 實物 92 mm）
  const MJ = [CYL_X[0] + PITCH / 2, ...CYL_X.slice(0, 3).map(x => x - PITCH / 2), CYL_X[3] - PITCH / 2];   // 5 道主軸頸
  const PUSH_DX = 0.15;                                           // 推桿在氣門外側 0.15（約 15 mm），讓出進排氣道
  const ARM_P = 0.25, ARM_V = 0.375;                              // 搖臂兩臂（yz 平面距離）：氣門端 ÷ 推桿端 = 1.5（估計值）
  const LIFT_V = u(10), LIFT_P = LIFT_V * ARM_P / ARM_V;          // 氣門升程 10 mm、推桿升程 6.7 mm（估計值）
  const CAM_RB = u(16), TAP_H = u(32), TAP_Y = CAM.y + CAM_RB;    // 凸輪基圓半徑、挺桿高、挺桿底
  const TIP = ROCK.y - 0.06;                                      // 氣門桿頂（關閉時）
  const SEAT_Y = DECK + 0.1, RET_Y = TIP - 0.055;                 // 彈簧座（缸頭內凹槽）、彈簧上座圈下緣
  const GEAR_X = CYL_X[0] + PITCH / 2 + 0.2;                      // 正時齒輪（引擎前端）
  const STEEL = '#c3c9d1', IRON = '#8d96a3', DARK = '#5b6168', BRONZE = '#b08850';

  const root = new THREE.Group(); root.name = 'engineDetail'; root.visible = false; P.add(root);
  const add = (par, m, x = 0, y = 0, z = 0) => { m.position.set(x, y, z); par.add(m); return m; };

  // ---------- 齒輪（沿 x 軸） ----------
  function gearX(rp, n, w, mod) {
    const sh = new THREE.Shape(), ra = rp + mod, rf = rp - mod * 1.25;
    for (let k = 0; k < n; k++) { const a = k / n * TAU, t = TAU / n, pts = [[rf, a - t * 0.5], [rf, a - t * 0.27], [ra, a - t * 0.12], [ra, a + t * 0.12], [rf, a + t * 0.27]];
      pts.forEach(([r, q], j) => (k || j ? sh.lineTo(r * Math.cos(q), r * Math.sin(q)) : sh.moveTo(r * Math.cos(q), r * Math.sin(q)))); }
    sh.closePath();
    const hole = new THREE.Path(); hole.absarc(0, 0, rp * 0.25, 0, TAU, true); sh.holes.push(hole);
    return new THREE.ExtrudeGeometry(sh, { depth: w, bevelEnabled: false, curveSegments: 2 }).translate(0, 0, -w / 2).rotateY(Math.PI / 2);
  }
  // 平面形狀（shape 的 X、Y）→ 沿 x 擠出：shape X → 場景 −z、shape Y → 場景 y
  const extX = (sh, w, seg = 8) => new THREE.ExtrudeGeometry(sh, { depth: w, bevelEnabled: false, curveSegments: seg }).translate(0, 0, -w / 2).rotateY(Math.PI / 2);
  const ringShape = (ro, ri, a0 = 0, a1 = TAU) => {   // 圓環（或一段圓弧環），shape 座標
    const s = new THREE.Shape();
    if (a1 - a0 >= TAU - 1e-6) { s.absarc(0, 0, ro, 0, TAU, false); const h = new THREE.Path(); h.absarc(0, 0, ri, 0, TAU, true); s.holes.push(h); return s; }
    s.absarc(0, 0, ro, a0, a1, false); s.absarc(0, 0, ri, a1, a0, true); s.closePath(); return s;
  };

  // ---------- 曲軸（主軸頸、曲柄銷、曲柄臂與平衡重、前端、後凸緣、曲軸正時齒輪） ----------
  const crank = new THREE.Group(); add(root, crank, 0, CR.y, CR.z);
  const JR = u(30), PR = u(26), WEB = 0.13, PINL = PITCH - 0.2 - 2 * WEB;   // 主軸頸半徑、曲柄銷半徑（估計值）
  let webMesh = null, webNoCW = null, jrnMesh = null, gearC = null, gearK = null;
  if (E) {
    // CAD 曲軸是一整件：依 x 把三角形分成曲柄臂（含平衡重）與軸頸，兩者各自的名稱、顏色與高亮；頂點共用、描邊用整件的
    const web = x => CYL_X.some(cx => { const d = Math.abs(x - cx); return d > PINL / 2 - 0.004 && d < PINL / 2 + WEB + 0.004; });
    const part = n => { const g = cg(n), p = g.attributes.position.array, ix = g.index.array, W = [], J = [];
      for (let t = 0; t < ix.length; t += 3) (web((p[3 * ix[t]] + p[3 * ix[t + 1]] + p[3 * ix[t + 2]]) / 3) ? W : J).push(ix[t], ix[t + 1], ix[t + 2]);
      const [w, j] = [W, J].map(a => { const o = new THREE.BufferGeometry(); o.setAttribute('position', g.attributes.position); o.setAttribute('normal', g.attributes.normal); o.setIndex(a); return o; });
      return { w, j, hull: hullOf(g) }; };
    const a = part('crank'), b = part('crank_nocw');
    jrnMesh = mk(a.j, STEEL, 'engine', 'crank', '曲軸（主軸頸與曲柄銷）', { outline: false }); crank.add(jrnMesh);
    webMesh = mk(a.w, IRON, 'engine', 'crank', '曲柄臂與平衡重', { hull: a.hull }); crank.add(webMesh);
    webNoCW = { geo: b.w, hull: b.hull, geo0: a.w, hull0: a.hull, j: b.j, j0: a.j };
    crank.add(gearC = cm('gear_crank', '#b9a37a', 'engine', 'crank', '曲軸正時齒輪'));
    add(root, cm('main_caps', IRON, 'engine', 'crank', '主軸承蓋')); add(root, cm('main_shells', BRONZE, 'engine', 'crank', '主軸承', { outline: false })); add(root, cm('main_bolts', DARK, 'engine', 'crank', '主軸承蓋螺栓', { outline: false }));
  } else {
    const jg = [], wg = [], wn = [];
    MJ.forEach(x => jg.push(cylX(JR, 0.2, 28).translate(x, 0, 0)));
    jg.push(cylX(u(22), GEAR_X - MJ[0] + 0.1, 24).translate((MJ[0] + GEAR_X + 0.1) / 2, 0, 0));          // 前端軸（正時齒輪；皮帶輪在外觀模型的正時齒輪蓋外）
    jg.push(cylX(u(36), MJ[4] - 0.1 - FLY_X, 28).translate((MJ[4] - 0.1 + FLY_X) / 2, 0, 0));             // 後端軸
    jg.push(cylX(u(48), 0.1, 32).translate(FLY_X + 0.13, 0, 0));                                           // 後凸緣（鎖飛輪）
    CYL_X.forEach((x, i) => {
      const a = PIN[i], py = Math.cos(a) * R, pz = Math.sin(a) * R;
      jg.push(cylX(PR, PINL + 0.02, 28).translate(x, py, pz));
      // 曲柄臂：曲柄銷那端是半圓，另一側是扇形平衡重（counterweight）
      const sx = -pz, sy = py, th = Math.atan2(sy, sx), sh = new THREE.Shape(), rw = u(34), rc = u(66), cw = 1.15;
      for (let k = 0; k <= 12; k++) { const q = th - Math.PI / 2 + k / 12 * Math.PI; const p = [sx + rw * Math.cos(q), sy + rw * Math.sin(q)]; k ? sh.lineTo(...p) : sh.moveTo(...p); }
      for (let k = 0; k <= 16; k++) { const q = th + Math.PI - cw + k / 16 * 2 * cw; sh.lineTo(rc * Math.cos(q), rc * Math.sin(q)); }
      sh.closePath();
      for (const s of [-1, 1]) wg.push(extX(sh, WEB).translate(x + s * (PINL / 2 + WEB / 2), 0, 0));
      // 沒有平衡重的曲柄臂（2.1「曲軸」小步可以拿掉平衡重比較）：只包住主軸頸與曲柄銷
      const sn = new THREE.Shape(), rj = u(36);
      for (let k = 0; k <= 12; k++) { const q = th - Math.PI / 2 + k / 12 * Math.PI; const p = [sx + rw * Math.cos(q), sy + rw * Math.sin(q)]; k ? sn.lineTo(...p) : sn.moveTo(...p); }
      for (let k = 0; k <= 12; k++) { const q = th + Math.PI / 2 + k / 12 * Math.PI; sn.lineTo(rj * Math.cos(q), rj * Math.sin(q)); }
      sn.closePath();
      for (const s of [-1, 1]) wn.push(extX(sn, WEB).translate(x + s * (PINL / 2 + WEB / 2), 0, 0));
    });
    crank.add(mk(mg(jg), STEEL, 'engine', 'crank', '曲軸（主軸頸與曲柄銷）'));
    webMesh = mk(mg(wg), IRON, 'engine', 'crank', '曲柄臂與平衡重'); crank.add(webMesh);
    webNoCW = { geo: mg(wn) }; webNoCW.hull = c.hullGeo(webNoCW.geo); webNoCW.geo0 = webMesh.geometry; webNoCW.hull0 = webMesh.children.find(o => o.isMesh).geometry;
    crank.add(mk(gearX(0.335, 20, 0.15, 0.04).translate(GEAR_X, 0, 0), '#b9a37a', 'engine', 'crank', '曲軸正時齒輪'));
  }
  // 主軸承（下半軸承座蓋、軸承殼、螺栓）：固定不動
  if (!E) {
    const caps = [], shells = [], bolts = [];
    MJ.forEach(x => {
      const sh = new THREE.Shape(); sh.moveTo(-0.33, 0); sh.lineTo(-0.33, -0.12); sh.lineTo(-0.2, -0.2); sh.lineTo(0.2, -0.2); sh.lineTo(0.33, -0.12); sh.lineTo(0.33, 0);
      sh.absarc(0, 0, JR + 0.02, 0, -Math.PI, true); sh.closePath();
      caps.push(extX(sh, 0.17, 12).translate(x, 0, 0).translate(0, CR.y - 0.0, CR.z));
      shells.push(cylX(JR + 0.02, 0.17, 28).translate(x, CR.y, CR.z));
      for (const s of [-1, 1]) bolts.push(new THREE.CylinderGeometry(0.035, 0.035, 0.06, 6).translate(x, CR.y - 0.2 - 0.03, CR.z + s * 0.25));
    });
    // 軸承殼要露在軸頸外一點點才看得到：做成開口薄管
    add(root, mk(mg(caps), IRON, 'engine', 'crank', '主軸承蓋'));
    add(root, mk(mg(shells.map(g => g)), BRONZE, 'engine', 'crank', '主軸承', { outline: false }));
    add(root, mk(mg(bolts), DARK, 'engine', 'crank', '主軸承蓋螺栓', { outline: false }));
  }
  // ---------- 飛輪與齒圈 ----------
  const fly = new THREE.Group(); add(root, fly, FLY_X, CR.y, CR.z);
  {
    const prof = lathe([[u(25), -0.08], [FLY_R - 0.02, -0.08], [FLY_R, -0.06], [FLY_R, 0.08], [FLY_R * 0.55, 0.08], [FLY_R * 0.5, 0.04], [u(40), 0.04], [u(40), 0.1], [u(25), 0.1]], 64).rotateZ(-Math.PI / 2);
    fly.add(mk(c.cad ? c.cad.geometry('flywheel').clone() : prof, IRON, 'engine', 'crank', '飛輪'));   // 12/22：和傳動系同一份 CAD 飛輪（tr-cad.js）
    fly.add(mk(c.cad ? c.cad.geometry('ring_gear').clone() : mg(Array.from({ length: 60 }, (_, i) => { const a = i / 60 * TAU; return new THREE.BoxGeometry(0.09, 0.07, 0.05).applyMatrix4(new THREE.Matrix4().makeRotationX(a).setPosition(0.02, Math.cos(a) * (FLY_R + 0.03), Math.sin(a) * (FLY_R + 0.03))); })
      .concat([cylX(FLY_R + 0.005, 0.1, 64).translate(0.02, 0, 0)])), STEEL, 'engine', 'crank', '飛輪齒圈'));
    fly.add(E ? cm('flywheel_bolts', DARK, 'engine', 'crank', '飛輪螺栓', { outline: false }) : mk(mg(Array.from({ length: 6 }, (_, i) => { const a = i / 6 * TAU; return cylX(0.035, 0.06, 6).translate(0.13, Math.cos(a) * u(38) * 0.75, Math.sin(a) * u(38) * 0.75); })), DARK, 'engine', 'crank', '飛輪螺栓', { outline: false }));
  }

  // ---------- 活塞（含環槽、3 道環、活塞銷）與連桿（含大端蓋、螺栓） ----------
  const pistons = [], rods = [];
  const mm = v => u(v);
  for (let i = 0; i < 4; i++) {
    const g = new THREE.Group(); add(root, g, CYL_X[i], 0, 0);
    if (E) {
      const k = i + 1, r = new THREE.Group(); add(root, r, CYL_X[i], CR.y, 0);
      g.add(cm('piston_' + k, '#d9dde2', 'engine', 'crank', '活塞'), cm(['ring_comp1_' + k, 'ring_comp2_' + k], '#4a4f56', 'engine', 'crank', '活塞環（壓縮環）', { outline: false }),
        cm('ring_oil_' + k, '#8a6f4e', 'engine', 'crank', '活塞環（油環）', { outline: false }), cm('piston_pin_' + k, '#9aa3ad', 'engine', 'crank', '活塞銷', { outline: false }));
      r.add(cm('rod_' + k, STEEL, 'engine', 'crank', '連桿'), cm('rod_cap_' + k, '#aeb5bd', 'engine', 'crank', '連桿蓋'), cm('rod_bolts_' + k, DARK, 'engine', 'crank', '連桿螺栓', { outline: false }),
        cm(['rod_shell_' + k, 'rod_bush_' + k], BRONZE, 'engine', 'crank', '連桿軸承與襯套', { outline: false }));
      pistons.push(g); rods.push(r); continue;
    }
    const cr = CH, y = d => cr - mm(d), bot = y(80);
    // 環槽：第一道壓縮環 6–8.5 mm、第二道 12–14.5 mm、油環 18–22 mm（離活塞頂，估計值）；環槽深 1.7 mm
    const G = RP - mm(1.7), TL = RP - mm(0.25);
    const body = lathe([[0, y(14)], [mm(34), y(14)], [mm(34), bot], [RP, bot], [RP, y(22)], [G, y(22)], [G, y(18)], [RP, y(18)], [RP, y(14.5)], [G, y(14.5)], [G, y(12)], [RP, y(12)], [RP, y(8.5)], [G, y(8.5)], [G, y(6)], [TL, y(6)], [TL, y(0.6)], [TL - mm(0.6), cr], [0, cr]], 40);
    g.add(mk(body, DS('#d9dde2'), 'engine', 'crank', '活塞'));
    const ring = (d0, d1, ri) => lathe([[ri, y(d1)], [RB - mm(0.05), y(d1)], [RB - mm(0.05), y(d0)], [ri, y(d0)], [ri, y(d1)]], 40);
    g.add(mk(mg([ring(6.05, 8.45, G + mm(0.2)), ring(12.05, 14.45, G + mm(0.2))]), DS('#4a4f56'), 'engine', 'crank', '活塞環（壓縮環）', { outline: false }));
    g.add(mk(mg([ring(18.05, 19.1, G + mm(0.2)), ring(20.9, 21.95, G + mm(0.2)), ring(19.1, 20.9, G + mm(0.9))]), DS('#8a6f4e'), 'engine', 'crank', '活塞環（油環）', { outline: false }));
    g.add(mk(cylX(mm(14), RP * 2 - mm(4), 20), '#9aa3ad', 'engine', 'crank', '活塞銷'));
    pistons.push(g);
    // 連桿：本機座標原點在大端中心（曲柄銷），+y 往小端（活塞銷）；寬面在 yz 平面
    const r = new THREE.Group(); add(root, r, CYL_X[i], CR.y, 0);
    const T = mm(24), half = (a0, a1) => extX(ringShape(mm(35), PR + mm(1), a0, a1), T, 16);
    const beam = (w0, w1, y0, y1, th) => { const s = new THREE.Shape(); s.moveTo(-w0, y0); s.lineTo(w0, y0); s.lineTo(w1, y1); s.lineTo(-w1, y1); s.closePath(); return extX(s, th, 1); };
    const flange = (sd, w0, w1, y0, y1, th) => { const s = new THREE.Shape(); s.moveTo(sd * (w0 - mm(4)), y0); s.lineTo(sd * w0, y0); s.lineTo(sd * w1, y1); s.lineTo(sd * (w1 - mm(4)), y1); s.closePath(); return extX(s, th, 1); };
    const yS = L0 - mm(17), yB = mm(28);
    const body2 = [extX(ringShape(mm(19), mm(14.5)), T, 20).translate(0, L0, 0), half(0, Math.PI),
      beam(mm(15), mm(10), yB, yS, mm(8)),                                                     // 腹板（web）
      ...[-1, 1].map(s => flange(s, mm(15), mm(10), yB, yS, T)),                               // 兩側翼板：I 形斷面
      ...[-1, 1].map(s => new THREE.BoxGeometry(T, mm(14), mm(12)).translate(0, mm(7), s * mm(39)))];   // 大端螺栓座
    r.add(mk(mg(body2), STEEL, 'engine', 'crank', '連桿'));
    r.add(mk(mg([half(Math.PI, TAU), ...[-1, 1].map(s => new THREE.BoxGeometry(T, mm(14), mm(12)).translate(0, -mm(7), s * mm(39)))]), '#aeb5bd', 'engine', 'crank', '連桿蓋'));
    r.add(mk(mg([-1, 1].flatMap(s => [new THREE.CylinderGeometry(mm(4.5), mm(4.5), mm(36), 8).translate(0, -mm(2), s * mm(39)), new THREE.CylinderGeometry(mm(7), mm(7), mm(5), 6).translate(0, -mm(16), s * mm(39))])), DARK, 'engine', 'crank', '連桿螺栓', { outline: false }));
    rods.push(r);
  }

  // ---------- 凸輪軸（軸、軸頸、8 個凸輪、凸輪軸正時齒輪） ----------
  const cam = new THREE.Group(); add(root, cam, 0, CAM.y, CAM.z);
  const camX = [];                                                  // 每缸 [進氣, 排氣] 推桿／挺桿／凸輪的 x
  CYL_X.forEach(x => camX.push([x + 0.16 + PUSH_DX, x - 0.16 - PUSH_DX]));
  if (E) cam.add(cm('camshaft', STEEL, 'valve', 'head', '凸輪軸'), gearK = cm('gear_cam', '#b9a37a', 'valve', 'head', '凸輪軸正時齒輪'));   // 軸頸 4 個（推測），避開 8 支挺桿
  else {
  cam.add(mk(mg([cylX(u(11), CYL_X[0] - CYL_X[3] + 1.05).translate((CYL_X[0] + CYL_X[3]) / 2 + 0.12, 0, 0),
    ...[MJ[0], MJ[2], MJ[4]].map(x => cylX(u(19), 0.12, 24).translate(x, 0, 0))]), STEEL, 'valve', 'head', '凸輪軸'));
  cam.add(mk(gearX(0.67, 40, 0.15, 0.04).translate(GEAR_X, 0, 0), '#b9a37a', 'valve', 'head', '凸輪軸正時齒輪'));
  }
  const lobeCache = new Map();
  let lobeMesh = null;
  const lobeOne = E ? makeLobeOne({ THREE, extX, u, CAM_RB, LIFT_P }) : lobePlain;   // CAD 挺桿是圓弧底：輪廓要配合，不然會陷進去
  function lobePlain(D, beta) {   // D：開啟期（曲軸角，度）；beta：凸輪鼻的角度（凸輪軸本機座標，度）
    const sh = new THREE.Shape(), N = 72;
    for (let j = 0; j < N; j++) { const b = (j / N) * 360 - 180, l = Math.abs(2 * b) < D / 2 ? Math.cos(Math.PI * 2 * b / D) ** 2 : 0, r = CAM_RB + LIFT_P * l, a = b * D2R;
      if (j) sh.lineTo(-r * Math.sin(a), r * Math.cos(a)); else sh.moveTo(-r * Math.sin(a), r * Math.cos(a)); }
    sh.closePath();
    return extX(sh, u(13), 1).rotateX(beta * D2R);
  }
  const durIn = () => 180 + VT.ivo + VT.ivc, durEx = () => 180 + VT.evo + VT.evc;
  const peakIn = () => (360 - VT.ivo + 540 + VT.ivc) / 2, peakEx = () => (180 - VT.evo + 360 + VT.evc) / 2;
  const P_ = { shift: 0 };                                           // 正時偏差（曲軸角，度；正 = 延後）：2.2「正時齒輪」用
  let lobeKey = '';
  function updLobes() {
    const key = [Math.round(durIn()), Math.round(durEx()), Math.round(peakIn()), Math.round(peakEx()), Math.round(P_.shift)].join(',');
    if (key === lobeKey) return; lobeKey = key;
    let geo = lobeCache.get(key);
    if (!geo) {
      const gs = [];
      CYL_X.forEach((x, i) => { for (const [k, j] of [['in', 0], ['ex', 1]]) gs.push(lobeOne(k === 'in' ? durIn() : durEx(), (OFF[i] + (k === 'in' ? peakIn() : peakEx()) + P_.shift) / 2).translate(camX[i][j], 0, 0)); });
      geo = mg(gs); geo.userData.hull = c.hullGeo(geo);
      if (lobeCache.size > 24) { const k0 = lobeCache.keys().next().value; const g0 = lobeCache.get(k0); g0.dispose(); g0.userData.hull.dispose(); lobeCache.delete(k0); }
      lobeCache.set(key, geo);
    }
    if (!lobeMesh) { lobeMesh = mk(geo, IRON, 'valve', 'head', '凸輪'); cam.add(lobeMesh); return; }
    swapGeo(lobeMesh, geo, geo.userData.hull);
  }
  updLobes();

  // ---------- 配氣：挺桿、推桿、搖臂、氣門（含彈簧座圈）、氣門彈簧 ----------
  // 彈簧：6 圈螺旋線（高度 1，執行時以 scale.y 伸縮）
  const springGeo = (() => { const rS = u(13.5), n = 6.5, pts = [];
    for (let k = 0; k <= 160; k++) { const t = k / 160; pts.push(V3(rS * Math.cos(t * n * TAU), Math.min(1, Math.max(0, t)), rS * Math.sin(t * n * TAU))); }
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 160, u(1.9), 6, false); })();
  const pushHull = E && (() => { const b = new THREE.Box3().setFromBufferAttribute(E.geometry('pushrod_1').attributes.position); return hullOf(new THREE.CylinderGeometry(u(4.4), u(4.4), b.max.y - u(8), 14).translate(0, b.max.y / 2, 0)); })();   // 推桿的描邊只要一根圓柱（省面數）
  const valves = [], PLEN = ROCK.y - 0.1 - (TAP_Y + TAP_H);          // 推桿長
  CYL_X.forEach((x, i) => {
    for (const [k, j, dx] of [['in', 0, 0.16], ['ex', 1, -0.16]]) {
      const vx = x + dx, px = camX[i][j], rh = u(k === 'in' ? 18 : 16);
      if (E) {
        const n = valves.length + 1, [push, rock, vg] = [0, 0, 0].map(() => new THREE.Group());
        const tap = add(root, cm('tappet_' + n, STEEL, 'valve', 'head', '挺桿'), px, TAP_Y, CAM.z);
        add(root, push, px, TAP_Y + TAP_H, CAM.z); push.add(cm('pushrod_' + n, STEEL, 'valve', 'head', '推桿', { hull: pushHull }));                 // 下端在挺桿正上方，上端跟著搖臂螺絲擺（pose）
        add(root, rock, (px + vx) / 2, ROCK.y, ROCK.z); rock.add(cm('rocker_' + n, STEEL, 'valve', 'head', '搖臂'), cm('rocker_screw_' + n, DARK, 'valve', 'head', '搖臂調整螺絲', { outline: false }));
        add(root, vg, vx, DECK, 0); vg.add(cm('valve_' + n, k === 'in' ? '#4dabf7' : '#a0714d', 'valve', 'head', k === 'in' ? '進氣門' : '排氣門'), cm(['retainer_' + n, 'collets_' + n], '#9aa3ad', 'valve', 'head', '氣門彈簧座圈', { hull: hullOf(cg('retainer_' + n)) }));
        const spring = add(root, cm('spring_' + n, '#7b8fd6', 'valve', 'head', '氣門彈簧', { outline: false }), vx, SEAT_Y, 0);
        valves.push({ i, k, j, vx, px, tap, push, rock, vg, spring }); continue;
      }
      const tap = mk(mg([new THREE.CylinderGeometry(u(10), u(10), TAP_H, 16).translate(0, TAP_H / 2, 0), new THREE.CylinderGeometry(u(12.5), u(12.5), u(4), 20).translate(0, u(2), 0)]), STEEL, 'valve', 'head', '挺桿');
      add(root, tap, px, TAP_Y, CAM.z);
      const pz = ROCK.z - ARM_P, pTop = ROCK.y - 0.1, pLen = pTop - (TAP_Y + TAP_H);
      const push = new THREE.Group(); add(root, push, px, TAP_Y + TAP_H, pz);
      push.add(mk(mg([new THREE.CylinderGeometry(u(4), u(4), pLen, 8).translate(0, pLen / 2, 0), new THREE.SphereGeometry(u(5.5), 10, 8), new THREE.SphereGeometry(u(5.5), 10, 8).translate(0, pLen, 0)]), STEEL, 'valve', 'head', '推桿'));
      // 搖臂：轂套在搖臂軸上（x 在推桿與氣門中間），推桿端有調整螺絲與鎖緊螺帽，氣門端是壓腳
      const hx = (px + vx) / 2, rock = new THREE.Group(); add(root, rock, hx, ROCK.y, ROCK.z);
      const a = V3(px - hx, -0.02, -ARM_P), b = V3(vx - hx, -0.02, ARM_V), mid = a.clone().add(b).multiplyScalar(0.5), len = a.distanceTo(b);
      const arm = new THREE.BoxGeometry(0.075, 0.06, len + 0.06).applyMatrix4(new THREE.Matrix4().lookAt(V3(0, 0, 0), b.clone().sub(a), V3(0, 1, 0))).translate(mid.x, mid.y, mid.z);
      rock.add(mk(mg([arm, cylX(u(13), 0.1, 18), new THREE.BoxGeometry(0.06, 0.03, 0.05).translate(b.x, -0.045, b.z)]), STEEL, 'valve', 'head', '搖臂'));
      rock.add(mk(mg([new THREE.CylinderGeometry(u(3.5), u(3.5), 0.11, 8).translate(a.x, -0.045, a.z), new THREE.CylinderGeometry(u(6), u(6), 0.025, 6).translate(a.x, 0.005, a.z)]), DARK, 'valve', 'head', '搖臂調整螺絲', { outline: false }));
      // 氣門：本機原點在氣門頭底面（關閉時 = 缸體頂面 DECK），往上是桿
      const vg = new THREE.Group(); add(root, vg, vx, DECK, 0);
      const stemH = TIP - DECK, sr = u(4);
      vg.add(mk(mg([lathe([[0, 0], [rh, 0], [rh, u(1.5)], [rh - u(3), u(4.5)], [sr * 1.6, u(14)], [sr, u(22)], [sr, stemH], [0, stemH]], 28)]), k === 'in' ? '#4dabf7' : '#a0714d', 'valve', 'head', k === 'in' ? '進氣門' : '排氣門'));
      vg.add(mk(lathe([[sr, RET_Y - DECK], [u(14), RET_Y - DECK], [u(14), RET_Y - DECK + u(2.5)], [u(9), RET_Y - DECK + u(7)], [sr, RET_Y - DECK + u(7)]], 20), '#9aa3ad', 'valve', 'head', '氣門彈簧座圈'));
      const spring = mk(springGeo, '#7b8fd6', 'valve', 'head', '氣門彈簧', { outline: false }); add(root, spring, vx, SEAT_Y, 0);
      valves.push({ i, k, j, vx, px, tap, push, rock, vg, spring });
    }
  });
  // 搖臂軸與軸座
  if (E) { add(root, cm('rocker_shaft', STEEL, 'valve', 'head', '搖臂軸')); add(root, cm('rocker_pedestals', IRON, 'valve', 'head', '搖臂軸座')); }
  else add(root, mk(mg([cylX(u(9), CYL_X[0] - CYL_X[3] + 0.75).translate((CYL_X[0] + CYL_X[3]) / 2, ROCK.y, ROCK.z),
    ...MJ.map(x => new THREE.BoxGeometry(0.1, ROCK.y - HEAD_TOP + 0.03, 0.15).translate(x, (ROCK.y + HEAD_TOP) / 2 - 0.0, ROCK.z))]), IRON, 'valve', 'head', '搖臂軸'));
  // 缸頭內部（從右側剖切窗看得到）：氣門座、氣門導管、彈簧座、進排氣道、預燃室與喉道、噴油嘴
  {
    const seats = [], guides = [], sseat = [], pin = [], pex = [], pre = [], inj = [];
    for (const v of valves) {
      const rh = u(v.k === 'in' ? 18 : 16);
      seats.push(lathe([[rh - u(2.5), DECK + 0.001], [rh + u(2.5), DECK + 0.001], [rh + u(2.5), DECK + u(6)], [rh - u(1), DECK + u(6)]], 28).translate(v.vx, 0, 0));
      guides.push(lathe([[u(4.3), DECK + 0.07], [u(7), DECK + 0.07], [u(7), SEAT_Y + 0.08], [u(4.3), SEAT_Y + 0.08]], 14).translate(v.vx, 0, 0));
      sseat.push(lathe([[u(7), SEAT_Y - u(1.5)], [u(16), SEAT_Y - u(1.5)], [u(16), SEAT_Y], [u(7), SEAT_Y]], 20).translate(v.vx, 0, 0));
      const r0 = u(v.k === 'in' ? 14 : 12.5), cv = new THREE.CatmullRomCurve3([V3(v.vx, DECK + (E ? 0.055 : 0.03), 0), V3(v.vx, DECK + 0.11, -0.05), V3(v.vx, DECK + 0.16, -0.3), V3(v.vx, DECK + 0.16, -0.79)], false, 'centripetal');
      (v.k === 'in' ? pin : pex).push(new THREE.TubeGeometry(cv, 24, r0, 12, false));
    }
    CYL_X.forEach(x => {
      pre.push(new THREE.SphereGeometry(u(12), 18, 12).translate(x, DECK + 0.15, 0.5));
      pre.push(new THREE.TubeGeometry(new THREE.LineCurve3(V3(x, DECK + 0.09, 0.47), V3(x, DECK + 0.002, 0.27)), 1, u(4), 10, false));
      inj.push(lathe([[0, DECK + 0.225], [u(3), DECK + 0.225], [u(3), DECK + 0.26], [u(7), DECK + 0.27], [u(7), HEAD_TOP + 0.2], [u(9), HEAD_TOP + 0.2], [u(9), HEAD_TOP + 0.29], [u(4), HEAD_TOP + 0.29], [u(4), HEAD_TOP + 0.36], [0, HEAD_TOP + 0.36]], 12).translate(x, 0, 0.5));
    });
    let pm;
    if (E) {
      add(root, cm(['valve_seats_in', 'valve_seats_ex'], '#6f7780', 'engine', 'head', '氣門座', { outline: false })); add(root, cm('valve_guides', BRONZE, 'engine', 'head', '氣門導管', { outline: false }));
      add(root, cm('spring_seats', DARK, 'valve', 'head', '氣門彈簧座', { outline: false })); pm = [cm('prechambers', '#e0a040', 'fuel', 'head', '預燃室'), cm('injectors', STEEL, 'fuel', 'injpump', '噴油嘴')];
    } else {
    add(root, mk(mg(seats), '#6f7780', 'engine', 'head', '氣門座', { outline: false }));
    add(root, mk(mg(guides), BRONZE, 'engine', 'head', '氣門導管', { outline: false }));
    add(root, mk(mg(sseat), DARK, 'valve', 'head', '氣門彈簧座', { outline: false }));
    pm = [mk(mg(pre), DS('#e0a040'), 'fuel', 'head', '預燃室', { outline: false }), mk(mg(inj), STEEL, 'fuel', 'injpump', '噴油嘴')];
    }
    for (const m of pm) { add(root, m); m.userData.showIn = c.showPre; } for (const sp of c.spray || []) sp.userData.showIn = c.showPre;   // 2.1「壓縮比」小步也要看得到（平常屬於燃油系統）
    add(root, mk(mg(pin), DS('#8fc4ea'), 'engine', 'head', '進氣道', { outline: false }));
    add(root, mk(mg(pex), DS('#c99a73'), 'engine', 'head', '排氣道', { outline: false }));
    // 汽缸墊（head gasket）：缸體與缸頭之間的薄墊片，缸徑處開孔
    const sh = new THREE.Shape(), x0 = CYL_X[3] - 0.42, x1 = CYL_X[0] + 0.42;
    sh.moveTo(x0, -0.78); sh.lineTo(x1, -0.78); sh.lineTo(x1, 0.78); sh.lineTo(x0, 0.78); sh.closePath();
    CYL_X.forEach(x => { const h = new THREE.Path(); h.absarc(x, 0, RB + u(2), 0, TAU, true); sh.holes.push(h); });
    CYL_X.forEach(x => { const h = new THREE.Path(); h.absarc(x, 0.42, u(6), 0, TAU, true); sh.holes.push(h); });   // 預燃室喉道與水孔（示意）
    if (E) for (const v of valves) { const h = new THREE.Path(); h.absarc(v.px, CAM.z - 0.002, u(6), 0, TAU, true); sh.holes.push(h); }   // 推桿孔
    add(root, mk(new THREE.ExtrudeGeometry(sh, { depth: u(1.5), bevelEnabled: false, curveSegments: 24 }).rotateX(Math.PI / 2).translate(0, DECK + u(0.75), 0), '#6d5a3e', 'engine', 'head', '汽缸墊', { outline: false }));
  }
  let capMesh = null, sealMesh = null, pumpG = null; const pump = [];
  if (E) {
    // 缸套：和右側剖切窗一起剖開（cut），另外補上中心面的切面（紅），看得出壁厚與頂端凸緣；切面只在剖切開著時顯示
    add(root, cm('liners', '#b7bcc2', 'engine', 'block', '缸套', { cut: true }));
    const seal = [-1.645, -1.704].flatMap(y => [-1, 1].map(s => new THREE.PlaneGeometry(0.014, 0.027).translate(s * 0.3552, y, 0)));   // 下緣兩道密封圈（O 形環）的斷面
    sealMesh = add(root, mk(mg(CYL_X.flatMap(x => seal.map(g => g.clone().translate(x, 0, 0)))), '#23272c', 'engine', 'block', '缸套密封圈', { outline: false }), 0, 0, 0.004);
    const cap = sliceZ(E.single('liners'), 0); capMesh = add(root, mk(mg(CYL_X.map(x => cap.clone().translate(x, 0, 0))), '#c22929', 'engine', 'block', '缸套', { outline: false }), 0, 0, 0.002);
    add(root, cm(['oil_pump_body', 'oil_pump_drive', 'oil_pump_idler'], '#7d858e', 'engine', 'block', '機油泵'));
    // 噴油泵剖窗裡的柱塞組（2.3）：4 支柱塞依點火順序上下、彈簧跟著壓縮；取代 tractor-model.js injCut 的簡化套筒與彈簧（tractor-lab.js 的 pumpOld）
    pumpG = new THREE.Group(); root.add(pumpG); const o = E.part('pump_barrels').offset, sp = E.single('pump_springs').clone(); sp.computeBoundingBox(); const top = sp.boundingBox.max.y; sp.translate(0, -top, 0);
    pumpG.add(cm('pump_barrels', STEEL, 'fuel', 'injpump', '柱塞套筒'), cm('pump_sleeves', BRONZE, 'fuel', 'injpump', '控制套筒', { outline: false }));
    const pl = E.single('pump_plungers'), st = E.single('pump_spring_seats');
    for (const [x] of E.part('pump_plungers').repeat_pos) { const g = new THREE.Group(); add(pumpG, g, x, o[1], o[2]);
      g.add(mk(pl, '#e4e8ec', 'fuel', 'injpump', '柱塞', { hull: hullOf(pl) }), mk(st, DARK, 'fuel', 'injpump', '柱塞彈簧下座', { outline: false }));
      pump.push({ g, y: o[1], h: sp.boundingBox.max.y - sp.boundingBox.min.y, spr: add(pumpG, mk(sp, '#7b8fd6', 'fuel', 'injpump', '柱塞彈簧', { outline: false }), x, o[1] + top, o[2]) }); }
  } else {
  // 缸套（濕式，頂端凸緣）：內徑 82 mm，和右側剖切窗一起剖開
  add(root, mk(mg(CYL_X.map(x => lathe([[RB, -1.85], [RB + u(5), -1.85], [RB + u(5), DECK - 0.06], [RB + u(9), DECK - 0.05], [RB + u(9), DECK - 0.002], [RB, DECK - 0.002], [RB, -1.85]], 40).translate(x, 0, 0))), '#b7bcc2', 'engine', 'block', '缸套', { cut: true }));
  // 機油泵（第 1、2 缸之間的主軸承蓋下方，齒輪泵；接油底殼的吸油管，位置為示意）
  add(root, mk(mg([new THREE.BoxGeometry(0.26, 0.17, 0.34).translate(MJ[1], CR.y - 0.72, 0.18), new THREE.CylinderGeometry(0.03, 0.03, 0.3, 8).translate(MJ[1], CR.y - 0.5, 0.18)]), '#7d858e', 'engine', 'block', '機油泵'));
  }

  // ---------- 運動 ----------
  function win(ψ, a, b) { let x = ψ; if (x < a) x += 720; return x >= a && x <= b ? (x - a) / (b - a) : -1; }
  const phaseOf = (i, th) => (((th - OFF[i]) % 720) + 720) % 720;
  function lift(ψ, k, shift = P_.shift) {   // 氣門升程 0–1（正時偏差 shift：延後為正）
    const p = ((ψ - shift) % 720 + 720) % 720;
    const w = k === 'in' ? win(p, 360 - VT.ivo, 540 + VT.ivc) : win(p, 180 - VT.evo, 360 + VT.evc);
    return w < 0 ? 0 : Math.sin(Math.PI * w) ** 2;
  }
  const PUMP_LIFT = u(7);                                          // 噴油泵柱塞升程（估計值）
  const S = { cr: 21, crown: [0, 0, 0, 0], L: L0 };
  // 活塞銷到曲軸中心的距離（連桿有效長度 Le 隨壓縮比微調：見 hc）
  const pinY = (φ, Le) => R * Math.cos(φ) + Math.sqrt(Le * Le - (R * Math.sin(φ)) ** 2);
  function pose(th) {
    S.cr = c.cr ? c.cr() : 21; const Le = L0 + hc(21) - hc(S.cr); S.L = Le;
    updLobes();
    crank.rotation.x = th * D2R; fly.rotation.x = th * D2R; cam.rotation.x = -th / 2 * D2R;   // 正時齒輪外嚙合：凸輪軸反轉、半速
    CYL_X.forEach((x, i) => {
      const φ = th * D2R + PIN[i], py = R * Math.cos(φ), pz = R * Math.sin(φ), yp = CR.y + pinY(φ, Le);
      pistons[i].position.y = yp; S.crown[i] = yp + CH;
      rods[i].position.set(x, CR.y + py, CR.z + pz); rods[i].rotation.x = Math.atan2(-pz, yp - (CR.y + py)); rods[i].scale.y = Le / L0;
      if (c.gas && c.gas[i]) { c.gas[i].position.y = S.crown[i]; c.gas[i].scale.y = Math.max(0.005, DECK - S.crown[i]); }
      if (c.spray && c.spray[i]) { c.spray[i].position.set(x, DECK + 0.215, 0.5); if (c.spray[i].visible) c.spray[i].scale.multiplyScalar(0.42); }
    });
    for (const v of valves) {
      const H = P_.hold, l0 = lift(phaseOf(v.i, th), v.k), l = H && H.i === v.i && H.k === v.k ? Math.max(l0, H.l) : l0, pl = LIFT_P * l, α = Math.asin(Math.min(1, pl / ARM_P)), d = ARM_V * Math.sin(α);
      v.tap.position.y = TAP_Y + pl; v.push.position.y = TAP_Y + TAP_H + pl; v.rock.rotation.x = α; v.vg.position.y = DECK - 0.012 - d;
      if (E) v.push.rotation.x = Math.asin((ROCK.z - ARM_P * Math.cos(α) - 0.1 * Math.sin(α) - CAM.z) / PLEN);   // 推桿上端跟著搖臂螺絲前後擺一點
      v.spring.scale.y = Math.max(0.05, RET_Y - d - SEAT_Y) / (E ? RET_Y - SEAT_Y : 1); v.d = d; v.l = l;          // CAD 彈簧本身就是氣門關閉時的長度
    }
    if (E) {
      gearC.visible = gearK.visible = !c.coverOn();                 // 正時齒輪蓋（原模型）比齒輪略小，蓋子實心顯示時（2.4、全車）齒尖會穿出：蓋住的齒輪不畫
      const on = c.cutOn(); capMesh.visible = sealMesh.visible = pumpG.visible = on;   // 剖切關閉、駕駛模式：缸套與噴油泵身完整，切面與柱塞組藏起來
      // 噴油泵凸輪軸 = 曲軸 ÷ 2：柱塞在噴油提前角前 40° 開始上升，封住進油孔後壓油，之後由彈簧推回（升程約 7 mm、上升區間為估計值）
      if (on) pump.forEach((p, i) => { const w = win(phaseOf(i, th), 680 - c.injAdv(), 880 - c.injAdv()), l = w < 0 ? 0 : PUMP_LIFT * Math.sin(Math.PI * w) ** 2; p.g.position.y = p.y + l; p.spr.scale.y = (p.h - l) / p.h; });
    }
  }

  // ---------- 和簡化引擎交叉淡入淡出 ----------
  let simple = [], mix = 0, target = 0;
  const spray0 = (c.spray || []).map(sp => sp.position.clone());
  const touched = new Set();
  function fade(objs, a) {
    for (const o of objs) o.traverse(m => {
      if (!m.isMesh || !m.userData.sys) return; const mat = m.material;
      if (!mat || Array.isArray(mat) || mat.isShaderMaterial || mat.isMeshBasicMaterial || (c.isGhost && c.isGhost(mat))) return;
      if (!touched.has(mat)) { touched.add(mat); mat.transparent = true; mat.needsUpdate = true; }
      mat.opacity = a; mat.depthWrite = a > 0.5;
    });
  }
  function restore() { for (const mat of touched) { mat.transparent = false; mat.opacity = 1; mat.depthWrite = true; mat.needsUpdate = true; } touched.clear(); }
  function apply() {
    root.visible = mix > 0.001; for (const o of simple) o.visible = mix < 0.999;
    if (mix > 0.001 && mix < 0.999) { fade([root], mix); fade(simple, 1 - mix); } else if (touched.size) restore();
  }
  // 每幀呼叫：want = 是否顯示精細引擎；instant：立即切換（減少動態、駕駛模式）。回傳是否還在淡入淡出
  function step(want, dt, instant) {
    target = want ? 1 : 0; if (mix === target) return false;
    mix = instant ? target : Math.max(0, Math.min(1, mix + Math.sign(target - mix) * dt / 0.7));
    apply();
    if (mix === 0 && c.spray) c.spray.forEach((sp, i) => { if (spray0[i]) sp.position.copy(spray0[i]); });   // 噴油錐回到簡化引擎的位置
    return mix !== target;
  }

  // 標籤用：零件位置（車身座標）
  const at = {
    piston: i => [CYL_X[i], S.crown[i] - u(8), RP + 0.02],
    ring: i => [CYL_X[i] + 0.12, S.crown[i] - u(13), RP],
    pin: i => [CYL_X[i] - RP, S.crown[i] - CH, 0.1],
    rod: i => { const r = rods[i]; return [CYL_X[i], r.position.y + Math.cos(r.rotation.x) * L0 * 0.45, r.position.z + Math.sin(r.rotation.x) * L0 * 0.45 + 0.1]; },
    cap: i => [CYL_X[i], rods[i].position.y - u(30), rods[i].position.z + 0.15],
    crank: () => [MJ[2], CR.y - JR - 0.06, 0.32],
    cw: i => [CYL_X[i] + PINL / 2 + WEB, CR.y - Math.cos(crank.rotation.x + PIN[i]) * u(55), -Math.sin(crank.rotation.x + PIN[i]) * u(55) + 0.1],
    main: j => [MJ[j], CR.y - 0.25, 0.3],
    fly: () => [FLY_X, CR.y + FLY_R + 0.12, 0.25],
    valve: (i, k) => { const v = valves[i * 2 + (k === 'in' ? 0 : 1)]; return [v.vx, DECK + 0.03 - (v.d || 0), 0.15]; },
    spring: (i, k) => { const v = valves[i * 2 + (k === 'in' ? 0 : 1)]; return [v.vx, SEAT_Y + 0.15, u(14)]; },
    rocker: (i, k) => { const v = valves[i * 2 + (k === 'in' ? 0 : 1)]; return [(v.px + v.vx) / 2, ROCK.y + 0.06, ROCK.z]; },
    push: (i, k) => { const v = valves[i * 2 + (k === 'in' ? 0 : 1)]; return [v.px, -0.85, E ? CAM.z : ROCK.z - ARM_P]; },
    tappet: (i, k) => { const v = valves[i * 2 + (k === 'in' ? 0 : 1)]; return [v.px, TAP_Y + TAP_H * 0.6 + (v.l || 0) * LIFT_P, CAM.z - 0.05]; },
    cam: () => [CYL_X[2], CAM.y - CAM_RB - 0.05, CAM.z],
    gearC: () => [GEAR_X + 0.05, CR.y - 0.36, 0.05],
    gearK: () => [GEAR_X + 0.05, CAM.y + 0.5, CAM.z - 0.3],
    pre: i => [CYL_X[i], DECK + 0.15, 0.6],
    inj: i => [CYL_X[i], HEAD_TOP + 0.25, 0.55],
    port: (i, k) => [CYL_X[i] + (k === 'in' ? 0.16 : -0.16), DECK + 0.16, -0.5],
    gasket: () => [CYL_X[3] - 0.3, DECK, 0.6],
    pump: () => [MJ[1], CR.y - 0.72, 0.36],
  };

  let cwOn = true;
  function setCW(on) {   // 平衡重：有／拿掉（換曲柄臂幾何）
    on = !!on; if (on === cwOn) return; cwOn = on;
    if (jrnMesh) swapGeo(jrnMesh, on ? webNoCW.j0 : webNoCW.j);
    swapGeo(webMesh, on ? webNoCW.geo0 : webNoCW.geo, on ? webNoCW.hull0 : webNoCW.hull);
    tag(webMesh, 'crank', on ? '曲柄臂與平衡重' : '曲柄臂');
  }
  return {
    root, pose, setCW, step, hideSpring(on) { for (const v of valves) if (v.i === 0) v.spring.visible = !on; }, at, lift, phaseOf, P: P_, S,
    setSimple(list) { simple = list; apply(); },
    parts: { crank, pistons, gearK: () => gearK, pump }, valve: (i, k) => { const v = valves[i * 2 + (k === 'in' ? 0 : 1)]; return [v.tap, v.push, v.rock, v.vg, v.spring]; },   // 給 tr-hands.js：可以抓的零件
    get mix() { return mix; }, get on() { return mix > 0.999; },
    dims: { R, L0, CH, hc, RB, u, LIFT_V, LIFT_P, ARM: ARM_V / ARM_P, CAM_RB, SEAT_Y, RET_Y, KS, UNIT },
    stroke: ψ => ψ < 180 ? 'pow' : ψ < 360 ? 'ex' : ψ < 540 ? 'in' : 'comp',
  };
}
