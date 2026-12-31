// 原理圖鑑｜油電車頁的備用車殼：本站自己設計的五門跨界車（網站沒有載入這個檔，現在用的是 cross-shell.js）。網格在 js/data/cross-shell-own-data.js，介面相同，要換回來時改 cross-lab.js 的 import
// 車殼三種狀態：solid 裝著、glass 透明、off 拿掉，中間淡入淡出。引擎蓋、四扇門、尾門、加油口蓋可以開
import * as THREE from 'three';
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
// 換別的車殼時照這個介面做就好（頁面只用這些）：
//   loaded（載入完成的 Promise）、ready()、setMode('solid'｜'glass'｜'off')、mode()、alpha()
//   open(部件, 0–1)、amount(部件) 目標開度、closeAll(除外 { 部件: 1 })、opened(部件) 現在開著嗎；部件：hood、doorFL／FR／RL／RR、hatch、flap
//   objs(部件) 可抓的網格、handle(部件) { at() 世界座標、dir、len }；jump() 直接到定位；tick(dt)；look() 重設顯示
// 併材質：kind [粗糙度, 金屬]；每種原料的顏色寫進頂點，一個零件最多六次繪製
const KIND = { paint: [0.3, 0.32], trim: [0.72, 0], gloss: [0.16, 0], metal: [0.24, 0.9], light: [0.12, 0], glass: [0.05, 0] };
const MAT = { paint: ['paint', '#8296a6'], gloss: ['gloss', '#15171b'], black: ['trim', '#2b2e33'], dark: ['trim', '#0e0f11'], cabin: ['trim', '#434951'], cabin2: ['trim', '#747b84'], seat: ['trim', '#505760'], seat2: ['trim', '#7b838d'], silver: ['metal', '#b4bac1'], chrome: ['metal', '#d9dde1'], mirror: ['metal', '#e6ecf2'], lamp: ['light', '#ffffff'], red: ['light', '#a8121b'], crystal: ['light', '#cfdbe6'], glass: ['glass', '#26323b', 0.6], lens: ['glass', '#eef3f7', 0.2], redlens: ['glass', '#8c0d16', 0.7] };
// 會動的部件：[軸心, 軸方向, 全開角度]
const HINGE = { hood: [[2.55, 10.95, 0], [0, 0, 1], -0.92], doorFL: [[5.75, 8, 8.45], [0, 1, 0], -1.12], doorRL: [[15.75, 8, 8.5], [0, 1, 0], -1.12], doorFR: [[5.75, 8, -8.45], [0, 1, 0], 1.12], doorRR: [[15.75, 8, -8.5], [0, 1, 0], 1.12], hatch: [[31.2, 15.0, 0], [0, 0, 1], 1.2], flap: [[25.0, 8.4, 8.75], [0, 1, 0], -1.9] };
const CARD = { body: ['車身', 'Body Shell', '本站自己設計的外形，用來標出每樣東西在車上的位置。'], hood: ['引擎蓋', 'Hood', '底下橫著放引擎和變速驅動。'], doorFL: ['左前門', 'Front Door'], doorFR: ['右前門', 'Front Door'], doorRL: ['左後門', 'Rear Door'], doorRR: ['右後門', 'Rear Door'], hatch: ['尾門', 'Tailgate'], flap: ['加油口蓋', 'Fuel Door', '左右邊是推測。'] };
// 可以抓的點，和手拉的 [方向, 開到底要拉多遠]
const HANDLE = { hood: [[-5.6, 10.3, 0], [-0.3, 1, 0], 9], doorFL: [[14.4, 8.4, 9.3], [-0.8, 0, 0.7], 6], doorRL: [[23.2, 8.6, 9.3], [-0.8, 0, 0.7], 6], doorFR: [[14.4, 8.4, -9.3], [-0.8, 0, -0.7], 6], doorRR: [[23.2, 8.6, -9.3], [-0.8, 0, -0.7], 6], hatch: [[35.0, 7.4, 0], [0.5, 1, 0], 9], flap: [[26.4, 8.4, 9.1], [-0.2, 0, 1], 2.4] };
// 撐桿：[部件, 車身端, 部件端（關著時的世界座標）, 筒長]，左右各一支
const STRUT = [['hood', [-3.9, 9.2, 6.9], [-1.05, 9.7, 6.4], 2.75], ['hatch', [32.9, 8.6, 6.8], [31.9, 12.6, 5.95], 3.9]];
const TO = { solid: 1, glass: 0.12, off: 0 };
async function load() {
  const m = await import('../data/cross-shell-own-data.js?v=1490'), bin = Uint8Array.from(atob(m.DATA), c => c.charCodeAt(0)), B = new Uint8Array(await new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  const r16 = (at, n) => { const o = new Uint16Array(n); let v = 0; for (let i = 0; i < n; i++) { v = (v + B[at + i] + (B[at + n + i] << 8)) & 65535; o[i] = v; } return o; };
  const pos = (at, n, mn, st) => { const p = new Float32Array(n * 3); for (let c = 0; c < 3; c++) { const q = r16(at + c * n * 2, n); for (let i = 0; i < n; i++) p[i * 3 + c] = mn[c] + q[i] * st[c]; } return p; };
  const P = {}, L = {}, add = (k, x) => (P[k] || (P[k] = [])).push(x), V = new THREE.Vector3(), mir = { doorFL: 'doorFR', doorRL: 'doorRR', fenderL: 'body', shellL: 'body' }, home = k => HINGE[k] || /^(seat|dash)$/.test(k) ? k : 'body';
  for (const [part, mat, at, v, t, mn, st] of m.MESH) {
    const p = pos(at, v, mn, st), n = new Float32Array(v * 3); let a = at + v * 6; const x = new Int16Array(r16(a, v).buffer), y = new Int16Array(r16(a + v * 2, v).buffer), ix = r16(a + v * 4, t * 3);
    for (let i = 0; i < v; i++) { let X = x[i] / 32000, Y = y[i] / 32000; const Z = 1 - Math.abs(X) - Math.abs(Y), k = Math.max(-Z, 0); X += X >= 0 ? -k : k; Y += Y >= 0 ? -k : k; V.set(X, Y, Z).normalize().toArray(n, i * 3); }
    add(home(part), { mat, p, n, ix }); if (mir[part]) { const p2 = p.slice(), n2 = n.slice(), i2 = ix.slice(); for (let i = 2; i < v * 3; i += 3) { p2[i] *= -1; n2[i] *= -1; } for (let i = 0; i < t * 3; i += 3) { i2[i] = ix[i + 1]; i2[i + 1] = ix[i]; } add(mir[part], { mat, p: p2, n: n2, ix: i2 }); } }
  for (const [part, at, len, mn, st] of m.LINE) { const p = pos(at, len.reduce((a, b) => a + b, 0), mn, st), put = (k, s) => { const o = L[k] || (L[k] = []); let a = 0; for (const n of len) { for (let i = 0; i < n - 1; i++) for (const j of [a + i, a + i + 1]) o.push(p[j * 3], p[j * 3 + 1], p[j * 3 + 2] * s); a += n; } }; if (home(part) === 'seat' || home(part) === 'dash') continue; put(home(part), 1); if (mir[part]) put(mir[part], -1); }
  return { P, L };
}
function join(list) { const kinds = {}; for (const o of list) (kinds[MAT[o.mat][0]] || (kinds[MAT[o.mat][0]] = [])).push(o); const C = new THREE.Color(), out = {};
  for (const [k, l] of Object.entries(kinds)) { const nv = l.reduce((a, o) => a + o.p.length / 3, 0), ni = l.reduce((a, o) => a + o.ix.length, 0), p = new Float32Array(nv * 3), n = new Float32Array(nv * 3), al = k === 'glass' ? 4 : 3, c = new Float32Array(nv * al), ix = new Uint32Array(ni); let a = 0, b = 0;
    for (const o of l) { const v = o.p.length / 3, [, col, op = 1] = MAT[o.mat]; p.set(o.p, a * 3); n.set(o.n, a * 3); C.set(col); for (let i = 0; i < v; i++) { c[(a + i) * al] = C.r; c[(a + i) * al + 1] = C.g; c[(a + i) * al + 2] = C.b; if (al === 4) c[(a + i) * al + 3] = op; } for (let i = 0; i < o.ix.length; i++) ix[b + i] = o.ix[i] + a; a += v; b += o.ix.length; }
    const g = out[k] = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); g.setAttribute('color', new THREE.BufferAttribute(c, al)); g.setIndex(new THREE.BufferAttribute(ix, 1)); }
  return out; }
export function createShell(kit, dark = () => false) {
  const g = kit.group('body.shell'), seat = kit.group('cabin.seat'), dash = kit.group('cabin.dash'), part = {}, mats = {}, lines = [], rim = { value: 0 };
  for (const [k, [r, m]] of Object.entries(KIND)) { const o = mats[k] = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: r, metalness: m, side: k === 'trim' ? THREE.DoubleSide : THREE.FrontSide, transparent: k === 'glass', depthWrite: k !== 'glass' }); if (k === 'light') { o.emissive.set('#ffffff'); o.emissiveIntensity = 0.06; }
    // 透明時邊緣濃、正面淡，看得出曲面，白底也不會消失
    o.onBeforeCompile = s => { s.uniforms.uRim = rim; s.fragmentShader = s.fragmentShader.replace('void main() {', 'uniform float uRim;\nvoid main() {').replace('#include <opaque_fragment>', 'float rimK = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 2.6);\ndiffuseColor.a = mix(diffuseColor.a, clamp(diffuseColor.a + rimK * 0.5, 0.0, 1.0), uRim);\noutgoingLight = mix(outgoingLight, outgoingLight * 0.62, uRim);\n#include <opaque_fragment>'); }; }
  const cab = {}; for (const k of ['trim', 'gloss', 'metal']) { const [r, m] = KIND[k]; cab[k] = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: r, metalness: m }); }
  const lineM = new THREE.LineBasicMaterial({ color: '#5b6b7a', transparent: true, opacity: 0, depthWrite: false });
  let a = 1, mode = 'solid', ready = false; const pos = {}, want = {}; for (const k in HINGE) pos[k] = want[k] = 0;
  const ax = new THREE.Vector3(), pose = () => { for (const k in HINGE) if (part[k]) part[k].quaternion.setFromAxisAngle(ax.set(...HINGE[k][1]), HINGE[k][2] * pos[k]); reach(); };
  const strut = [], sa = new THREE.Vector3(), sb = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), cyl = (r, l) => new THREE.CylinderGeometry(r, r, l, 12).translate(0, l / 2, 0), sm = { tube: new THREE.MeshStandardMaterial({ color: '#1d2024', roughness: 0.4 }), rod: new THREE.MeshStandardMaterial({ color: '#c9ced4', roughness: 0.25, metalness: 0.9 }) };
  for (const [k, A, B, l] of STRUT) for (const z of [1, -1]) { const t = new THREE.Mesh(cyl(0.11, l), sm.tube), r = new THREE.Mesh(cyl(0.05, l * 0.98), sm.rod), e = [0, 1].map(() => new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 8), sm.tube)), q = new THREE.Group(); q.add(t, r, ...e); q.userData.card = { t: '撐桿', en: 'Gas Strut', d: '筒裡是高壓氮氣，幫忙把重的蓋子頂住。' }; g.add(q); strut.push({ k, A: new THREE.Vector3(A[0], A[1], A[2] * z), B: new THREE.Vector3(B[0], B[1], B[2] * z).sub(ax.set(...HINGE[k][0])), t, r, e, q }); }
  const reach = () => { for (const o of strut) { const p = part[o.k], on = a > 0.995 && pos[o.k] > 0.02; o.q.visible = on; if (!on || !p) continue; sb.copy(o.B).applyQuaternion(p.quaternion).add(p.position); sa.copy(sb).sub(o.A).normalize(); o.t.position.copy(o.A); o.t.quaternion.setFromUnitVectors(up, sa); o.r.position.copy(sb); o.r.quaternion.setFromUnitVectors(up, sa.negate()); o.e[0].position.copy(o.A); o.e[1].position.copy(sb); } };
  function look() { const solid = a > 0.995; g.visible = ready && a > 0.01; g.userData.on = a > 0.4; rim.value = clamp((1 - a) * 1.4); lineM.opacity = clamp((1 - a) * 1.6) * clamp(a * 9) * 0.75; lineM.color.set(dark() ? '#aebccb' : '#4d5c6a'); for (const l of lines) l.visible = !solid; const bare = a < 0.5;   // 透明時只留外板、玻璃、燈和輪廓線
    for (const [k, m] of Object.entries(mats)) { const gl = k === 'glass', t = !solid || gl, f = gl ? clamp(a * 1.5) : k === 'paint' || solid ? a : a * (k === 'trim' ? 0.9 : 1); m.opacity = f; m.depthWrite = solid && !gl; if (m.transparent !== t) { m.transparent = t; m.needsUpdate = true; } } for (const k in part) for (const m of part[k].children) if (m.isMesh) { m.visible = !(bare && /trim|metal|gloss/.test(m.userData.kind)); m.renderOrder = m.userData.kind === 'glass' ? 5 : solid ? 0 : 4; } }
  const loaded = load().then(({ P, L }) => {
    for (const [k, list] of Object.entries(P)) { const geo = join(list), inside = k === 'seat' || k === 'dash', o = new THREE.Group(), pv = HINGE[k] ? HINGE[k][0] : [0, 0, 0]; o.position.set(...pv); (k === 'seat' ? seat : k === 'dash' ? dash : g).add(o);
      for (const [n, q] of Object.entries(geo)) { q.translate(-pv[0], -pv[1], -pv[2]); const m = new THREE.Mesh(q, inside ? cab[n] : mats[n]); m.userData.kind = n; m.userData.noLod = inside; if (inside) m.userData.base = { color: '#59606a', cut: false, op: 1 }; o.add(m); }
      if (inside) continue; part[k] = o; const c = CARD[k]; o.userData.card = { t: c[0], en: c[1], d: c[2] || '' };
      const l = new THREE.LineSegments(new THREE.BufferGeometry(), lineM); l.geometry.setAttribute('position', new THREE.Float32BufferAttribute(L[k] || [], 3)); l.geometry.translate(-pv[0], -pv[1], -pv[2]); l.userData.line = l.userData.noLod = true; l.raycast = () => {}; l.renderOrder = 6; o.add(l); lines.push(l); }
    ready = true; pose(); look(); kit.changed(); });
  const closeAll = (o = {}) => { for (const k in want) want[k] = o[k] || 0; };
  return { loaded, ready: () => ready, look, mode: () => mode, alpha: () => a, setMode(m) { mode = m; },
    open(k, v) { want[k] = clamp(v); }, amount: k => want[k], closeAll, opened: k => k ? pos[k] > 0.02 : Object.values(pos).some(v => v > 0.02),
    objs: k => part[k] ? [part[k]] : [], handle: k => { const [p, d, len] = HANDLE[k], q = HINGE[k][0]; return { at: () => { const v = new THREE.Vector3(p[0] - q[0], p[1] - q[1], p[2] - q[2]); return part[k] ? part[k].localToWorld(v) : v; }, dir: new THREE.Vector3(...d), len }; },
    jump() { a = TO[mode]; for (const k in want) pos[k] = want[k]; pose(); look(); },
    tick(dt) { let mv = false; const t = TO[mode]; if (a !== t) { a = Math.abs(t - a) < 0.012 ? t : a + (t - a) * (1 - Math.exp(-dt * 5)); look(); mv = true; } for (const k in pos) if (pos[k] !== want[k]) { pos[k] = Math.abs(want[k] - pos[k]) < 0.004 ? want[k] : pos[k] + (want[k] - pos[k]) * (1 - Math.exp(-dt * 7)); mv = true; } if (mv) pose(); return mv; } };
}
