// 原理圖鑑｜引擎種類：二行程（剖開的整台引擎）。鑄件由 engine-cast-two.js 提供（尺寸見 CAST_REQUEST.md）：拿掉 x > 0、z > 0 的一個象限。
// 座標：曲軸沿 z（+z 朝讀者、飛輪在 −z），汽缸 +y，排氣 +x、簧片進氣 −x、掃氣道在前後兩側。1 mm = Q。
import * as THREE from 'three';
import * as PG from './part-geo.js?v=1360';
import { BUILD, COL, u, lathe, cyl, at, merge, extrude } from './engine-parts.js?v=1360';
import { TAU, DEG, PH, partKit, gasMat, flow, mod, slider, stroke2, T2, G, Q } from './engines-models.js?v=1360';

const SC = Q / 0.05, CC = { ...COL, alu: '#c4cad1', alud: '#9aa4b0', iron: '#7d8792', bore: '#4a545f', inner: '#aab2bb', gask: '#c0713a', ring: '#2f3843', pipe: '#6d7680', chrome: '#eef1f4', jacket: '#7e8893', inj: '#8b97a5', brass: '#c59a35' };
export const castMat = c => CC[c] || c;
// 把鑄件零件組放進 group：o.sec 剖面、kit 描邊；回傳網格清單
export function putCast(P, cast, key, pk, par, { outline = true } = {}) {
  if (!cast.keys.includes(key)) return []; return cast.spec(key).map(p => { const s = p.c === 'sec' || p.c === 'seci'; const m = P.M(p.g, pk, castMat(p.c), s ? { section: p.o.section || p.c === 'seci' ? '#b7aab4' : '#e6b3a5' } : { hull: p.o.hull, outline: outline && !!p.o.hull }); m.userData.sec = s; par.add(m); return m; });
}

// set：{ cad 剖開的 CAD 鑄件, own 自製鑄件（CAD 載入失敗時用）, full() 需要完整外觀時才載入自製鑄件（含拿掉的那一角） }
export function twoStroke(kit, set) {
  const cast = set.cad || set.own, isCad = !!set.cad;
  const P = partKit(kit), group = new THREE.Group(), E = new THREE.Group(); E.scale.setScalar(SC); group.add(E);
  const M = (g, pk, c, o = {}) => P.M(g, pk, castMat(c), o), cutOnly = [], c = { n: 1, x: 0, a: 0, F: 0, pin: 1, px: 0 };
  const PKS = { cyl2x: 'fincyl', head2x: 'head2', case2x: 'cc2', seal2x: 'gask', stud2x: 'studs', reed2x: 'reed', carb2x: 'carb', pipe2x: 'epipe' };
  const ALL = new THREE.Group(), keepAll = isCad ? /pipe2x|carb2x/ : /^$/; E.add(ALL);
  const CUT = new THREE.Group(), FULL = new THREE.Group(), thin = /stud|pipe|carb|seal|reed/; E.add(CUT, FULL); let done = false;
  for (const [k, pk] of Object.entries(PKS)) putCast(P, cast, k, pk, keepAll.test(k) ? ALL : CUT, { outline: !thin.test(k) });
  const buildFull = own => { if (done || !own) return; done = true; for (const [k, pk] of Object.entries(PKS)) if (!keepAll.test(k)) for (const q of ['', 'Q']) putCast(P, own, k + q, pk, FULL, { outline: !thin.test(k) }).forEach(m => { if (m.userData.sec) m.visible = false; }); setCut(cut); };
  const put = (name, par, pk, only) => BUILD[name]().filter(p => !(p.o && (p.o.ghost || p.o.glass)) && (!only || only(p))).forEach(p => par.add(M(p.g, (typeof pk === 'string' ? pk : pk[p.c]) || 'piston', p.c, { hull: p.o && p.o.hull, outline: !(p.o && p.o.outline === false) })));
  // ---------- 曲軸：腹板在銷的一側是圓頭、另一側是半徑 50 的配重（活塞裙才過得去），前後主軸頸、輸出端花鍵 ----------
  const crank = new THREE.Group(); E.add(crank);
  { const s = new THREE.Shape(), n = 40, P0 = []; s.moveTo(u(27), u(40)); s.absarc(0, u(40), u(27), 0, Math.PI, false); s.quadraticCurveTo(u(-27), u(18), u(-39), u(2)); { const a0 = Math.PI - 0.04, a1 = TAU + 0.04; for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; s.lineTo(u(50 * Math.cos(a)), u(50 * Math.sin(a))); } } s.quadraticCurveTo(u(27), u(18), u(27), u(40)); void P0;
    const L = [at(cyl(21, 27, 'z', 40), 0, 40, 0)]; for (const k of [-1, 1]) L.push(extrude(s, 12, { bevel: 1.6, z: k > 0 ? 12.5 : -24.5, curve: 28 }), at(cyl(24, 1.4, 'z', 32), 0, 40, k * 12), at(cyl(20.5, 13, 'z', 36), 0, 0, k * 31));
    const sh = (a, b, r, r2) => { const g = lathe([[0, a], [r2, a], [r, a + 1.5], [r, b - 1.5], [r2, b], [0, b]], { seg: 40 }).rotateX(Math.PI / 2); return g; }; L.push(sh(36, 74, 16, 15.2), sh(-74, -36, 16, 15.2), sh(73, 80, 14, 13.4), sh(-94, -73, 14, 13.4)); crank.add(M(merge(L), 'crank', 'crank'));
    crank.add(M(PG.splineShaft(12.5 * 0.05, 79 * 0.05, 104 * 0.05, 14).rotateY(-Math.PI / 2), 'crank', 'steel', { outline: false })); }
  { const f = new THREE.Group(); f.position.z = u(-92); BUILD.fly().forEach(p => f.add(M(p.g, 'flywheel', p.c, { hull: p.o && p.o.hull, outline: !(p.o && p.o.outline === false) }))); crank.add(f); }
  // 主軸承（整顆不切，滾珠看得到）
  if (!isCad) { const b = PG.mapParts(PG.bearing(16, 31, 16, 9), g => PG.alongZ(g).scale(0.05, 0.05, 0.05)); for (const z of [38, -54]) { const g = new THREE.Group(); g.position.z = u(z); g.add(M(b.steel, 'main', 'steel', { outline: false }), M(b.cage, 'main', 'brass', { outline: false })); E.add(g); } }
  // ---------- 活塞、環、銷、連桿、火星塞 ----------
  const pist = new THREE.Group(), rod = new THREE.Group(); E.add(pist, rod); put('piston2', pist, 'piston'); put('rings', pist, 'ring1'); put('pin', pist, 'piston'); put('rod', rod, 'rod');
  const plug = new THREE.Group(); plug.position.y = u(234); put('plug', plug, 'plug'); E.add(plug);
  const spark = new THREE.Mesh(new THREE.SphereGeometry(u(4.5), 16, 12), new THREE.MeshBasicMaterial({ color: '#ffe066' })); spark.position.y = u(227); spark.raycast = () => {}; E.add(spark);
  // ---------- 汽缸內氣體：和鑄件剖掉同一個象限，切面貼齊缸壁 ----------
  const gm = gasMat(PH.in, { side: THREE.DoubleSide }); gm.userData.pk = 'gas'; const R = 39.7, a0 = Math.PI / 2, a1 = Math.PI * 1.5, body = new THREE.Group(), gas = [];
  const mk = (g, par) => { const m = new THREE.Mesh(g, gm); m.userData.pk = 'gas'; par.add(m); gas.push(m); cutOnly.push(m); return m; };
  mk(merge([new THREE.CylinderGeometry(u(R), u(R), 1, 54, 1, false, a0, a1).translate(0, 0.5, 0), new THREE.PlaneGeometry(u(R), 1).translate(u(R / 2), 0.5, 0), new THREE.PlaneGeometry(u(R), 1).rotateY(Math.PI / 2).translate(0, 0.5, u(R / 2))]), body); E.add(body);
  { const rs = (29 * 29 + 26 * 26) / 52 - 0.2, yc = 235.5 - 29.17, t = Math.acos((209.5 - yc) / rs), cap = new THREE.SphereGeometry(u(rs), 40, 14, Math.PI, a1, 0, t).translate(0, u(yc), 0), s = new THREE.Shape(); s.moveTo(0, u(209.5)); for (let i = 0; i <= 16; i++) { const q = t * (1 - i / 16); s.lineTo(u(rs * Math.sin(q)), u(yc + rs * Math.cos(q))); } s.closePath(); const f = new THREE.ShapeGeometry(s); mk(merge([cap, f, f.clone().rotateY(-Math.PI / 2)]), E); }
  // ---------- 流動：簧片 → 曲軸箱 → 掃氣道 → 汽缸；排氣口 → 排氣管 ----------
  const crv = p => new THREE.CatmullRomCurve3(p.map(q => new THREE.Vector3(u(q[0]), u(q[1]), u(q[2]))), false, 'centripetal');
  const fin = [1, -1].map(s => flow(E, crv([[-230, -4, 0], [-140, -4, 2], [-108, -4 + s * 5, 3], [-94, -4 + s * 14, 5], [-80, -4 + s * 25, 8], [-58, -4 + s * 34, 14], [-20, 8 + s * 46, 24]]), '#1971c2', 6, u(3)));
  const ftr = [1, -1].map(s => flow(E, crv([[14, 52, s * 20], [6, 58, s * 38], [3, 72, s * 53], [2, 92, s * 57], [2, 114, s * 57], [0, 130, s * 49], [-4, 137, s * 38], [-10, 150, s * 22], [-14, 172, s * 8], [-4, 196, 0]]), '#1971c2', 9, u(3)));
  const fex = flow(E, crv([[-10, 176, -6], [14, 156, -4], [36, 141, -2], [60, 138, 0], [84, 137, 0]]), '#495057', 7, u(3.2)), ftail = flow(E, crv([[136, 154, -330], [137, 156, -360], [139, 164, -395]]), '#868e96', 4, u(4));
  // ---------- 展示座 ----------
  { const s = PG.rect(260, 150, 12); const g = PG.slab(s, 0, 13, { b: 1.6, seg: 2 }).rotateX(-Math.PI / 2).translate(0, -111, 8).scale(0.05, 0.05, 0.05); E.add(P.M(g, 'stand', '#3e4854')); }

  let cut = true; function setCut(on) { cut = on; if (!on && !done) set.full().then(buildFull); const c = on || !done; CUT.visible = c; FULL.visible = !c; cutOnly.forEach(m => { m.visible = c; }); }
  const tmp = new THREE.Color(), pc = new THREE.Color(PH.pow), pc2 = new THREE.Color('#ffc078');
  function update(th, dt) {
    const sv = slider(th) / Q, px = Math.sin(th) * 40, py = Math.cos(th) * 40, cyc = mod(th, TAU), d = cyc / DEG, ph = stroke2(cyc);
    crank.rotation.z = -th; pist.position.y = u(sv); rod.position.set(u(px), u(py), 0); rod.rotation.z = Math.atan2(px, sv - py); body.position.y = u(sv + 38); body.scale.y = Math.max(0.01, u(209.5 - sv - 38));
    if (ph === 'pow') gm.color.copy(tmp.copy(pc).lerp(pc2, Math.min(1, d / T2.epo))); else gm.color.set(PH[ph]);
    spark.visible = cut && (d > 350 || d < 14); fex.on = cut && d > T2.epo && d < 360 - T2.epo; ftail.on = d > T2.epo && d < 360 - T2.epo; ftr.forEach(f => { f.on = cut && d > T2.tpo && d < 360 - T2.tpo; }); fin.forEach(f => { f.on = cut && (d > 200 && d < 350); });
    for (const f of [...fin, ...ftr, fex, ftail]) f.tick(dt, 1);
  }
  const an = (t, x, y, z) => { const o = new THREE.Object3D(); o.position.set(u(x), u(y), u(z)); E.add(o); return { obj: o, text: t, name: true }; };
  setCut(true); update(0, 0); const box = new THREE.Box3().setFromObject(group), foc = new THREE.Vector3(-2, 86, 0).multiplyScalar(Q);
  return { group, update, setCut, cyls: [c], pins: { 1: { px: 0, phi: 0, cs: [c] } }, span: 360, legend: ['pow', 'ex', 'scav', 'comp', 'in'], mats: P.mats, bounds: box, focus: { c: foc, r: 250 * Q }, view: [0.7, 0.4, 1],
    labels: [an('排氣口', 66, 118, 0), an('掃氣道', 0, 100, 57), an('簧片閥', -84, 24, 2), an('主軸承', 0, 30, 50), an('鑄鐵缸套', 0, 176, 42), an('膨脹室', 140, 176, -120)],
    rows: [{ label: '1', c }, { label: '曲軸箱', cc: true, c }], phaseAt: (row, th) => { const d = mod(th, TAU) / DEG; return row.cc ? (d > 200 && d < 350 ? 'in' : d < T2.tpo ? 'comp' : d < 360 - T2.tpo ? 'scav' : 'idle') : stroke2(mod(th, TAU)); } };
}
