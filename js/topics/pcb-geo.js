// 原理圖鑑｜電路板與電子零件（電變、飛控、感測器、圖傳等頁共用）
// 板子平放在 xy 平面、元件面朝 +z；addPcb() 回傳一個 Group，自己擺位置與方向。
//   防焊漆（板面）、銅箔走線（比板面略高、同色較亮）、鍍金焊墊、絲印、實際封裝外形；標記只寫功能，不寫廠牌。
import * as THREE from 'three';
import * as PG from './part-geo.js?v=1420';
import { plastic } from './drone-kit.js?v=1420';
const { merge, slab, rect, circle } = PG;
export const PCB = { mask: '#1f5f4a', maskDark: '#20262e', trace: '#2f7d62', gold: '#d9b24a', tin: '#d3d9e0', body: '#23282f', silk: '#eef2f4', cer: '#c9a57a' };
const box = (w, h, d, x, y, z, b = Math.min(w, h, d) * 0.08) => slab(rect(w, h, Math.min(w, h) * 0.06, x, y), z, z + d, { b });
// 鷗翼腳：從本體側面伸出、往下折、貼到板面
const gull = (x, y, dx, w, hz, L) => { const s = Math.sign(dx), p = PG.poly([[0, hz], [L * 0.35, hz], [L * 0.6, w * 0.35], [L, w * 0.35], [L, 0], [L * 0.5, 0], [L * 0.27, hz - w * 0.35], [0, hz - w * 0.35]], w * 0.05), g = slab(p, -w / 2, w / 2, { b: 0 }).rotateX(Math.PI / 2); if (s < 0) g.rotateZ(Math.PI); return g.translate(x, y, 0); };
// 每種封裝回傳 { body, tin, gold, mark… }，原點在封裝中心、z = 0 是板面；k = 尺寸倍率
export const PACK = {
  soic(n = 8, k = 1) { const p = 0.0165 * k, W = 0.042 * k, H = p * n / 2 + 0.006 * k, h = 0.018 * k, tin = []; for (let i = 0; i < n / 2; i++) for (const s of [-1, 1]) tin.push(gull(s * W / 2, (i - (n / 2 - 1) / 2) * p, s, 0.0065 * k, h * 0.55, 0.014 * k)); return { body: box(W, H, h, 0, 0, 0.002 * k), tin: merge(tin), silk: slab(circle(0.0028 * k, -W * 0.33, H * 0.38, 14), h + 0.002 * k, h + 0.0024 * k, { b: 0 }) }; },
  // 方形無引腳封裝：四邊焊墊只露出一點，中央有散熱墊
  qfn(w = 0.07, n = 8, k = 1) { w *= k; const p = w * 0.8 / n, tin = [], a = i => (i - (n - 1) / 2) * p; for (let i = 0; i < n; i++) for (const s of [-1, 1]) tin.push(box(w * 0.07, p * 0.5, 0.004 * k, s * w * 0.505, a(i), 0, 0), box(p * 0.5, w * 0.07, 0.004 * k, a(i), s * w * 0.505, 0, 0)); return { body: box(w, w, 0.014 * k, 0, 0, 0.001 * k), tin: merge(tin), silk: slab(circle(w * 0.045, -w * 0.36, w * 0.36, 14), 0.015 * k, 0.0154 * k, { b: 0 }) }; },
  // 功率 MOSFET（5 × 6）：一側大汲極片、另一側三支源極腳與一支閘極腳
  fet(k = 1) { const W = 0.05 * k, H = 0.06 * k, h = 0.011 * k, tin = [box(W * 0.88, 0.007 * k, 0.004 * k, 0, H * 0.53, 0, 0)]; for (let i = 0; i < 4; i++) tin.push(box(W * 0.12, 0.008 * k, 0.004 * k, (i - 1.5) * W * 0.254, -H * 0.53, 0, 0)); return { body: box(W, H, h, 0, 0, 0.001 * k), tin: merge(tin), silk: slab(circle(W * 0.05, -W * 0.36, -H * 0.36, 12), h + 0.001 * k, h + 0.0014 * k, { b: 0 }) }; },
  r(k = 1) { return { body: box(0.011 * k, 0.012 * k, 0.005 * k, 0, 0, 0), tin: merge([-1, 1].map(s => box(0.0045 * k, 0.0125 * k, 0.0055 * k, s * 0.0072 * k, 0, 0))) }; },
  c(k = 1) { return { cer: box(0.011 * k, 0.012 * k, 0.01 * k, 0, 0, 0), tin: merge([-1, 1].map(s => box(0.0045 * k, 0.0125 * k, 0.0105 * k, s * 0.0072 * k, 0, 0))) }; },
  xtal(k = 1) { return { tin: merge(box(0.036 * k, 0.028 * k, 0.004 * k, 0, 0, 0), box(0.032 * k, 0.024 * k, 0.006 * k, 0, 0, 0.004 * k)) }; },
};
// parts：[封裝, x, y, 參數（腳數或寬）, 倍率, 轉角]；pads／holes：[x, y, 半徑]；traces：[[x, y]…]（寬 tw）
export function pcb({ w, h, t = 0.016, r = 0.01, holes = [], pads = [], traces = [], parts = [], tw = 0.005, hr = 0.009, pr = 0.0085 }) {
  const H = holes.map(([x, y, q = hr]) => circle(q, x, y, 20)), o = { board: slab(rect(w, h, r), -t, 0, { b: t * 0.08, holes: H }), gold: [], trace: [], body: [], tin: [], silk: [], cer: [] };
  for (const [x, y, q = hr] of holes) o.gold.push(slab(circle(q * 1.75, x, y, 22), -t - 0.0006, 0.0008, { b: 0, holes: [circle(q, x, y, 20)] }));
  for (const [x, y, q = pr] of pads) o.gold.push(slab(rect(q * 1.7, q * 2.2, q * 0.4, x, y), 0, 0.001, { b: 0 }));
  for (const T of traces) for (let i = 1; i < T.length; i++) { const [a, b] = [T[i - 1], T[i]], L = Math.hypot(b[0] - a[0], b[1] - a[1]); o.trace.push(slab(rect(L + tw, tw, tw * 0.49), 0, 0.0007, { b: 0 }).rotateZ(Math.atan2(b[1] - a[1], b[0] - a[0])).translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0)); }
  for (const [type, x, y, n, k = 1, rot = 0] of parts) { const q = type === 'qfn' ? PACK.qfn(n || 0.07, 8, k) : type === 'soic' ? PACK.soic(n || 8, k) : PACK[type](k); for (const [key, g] of Object.entries(q)) o[key].push((rot ? g.rotateZ(rot) : g).translate(x, y, 0)); }
  for (const k of Object.keys(o)) if (Array.isArray(o[k])) o[k] = o[k].length ? merge(o[k]) : null; return o;
}
export function addPcb(parent, b, M, { mask = PCB.mask, trace = PCB.trace } = {}) {
  const G = new THREE.Group(), put = (g, c, ol = false) => g && G.add(M(g, c, ol)); put(b.board, plastic(mask, { roughness: 0.38 }), true); put(b.trace, plastic(trace, { roughness: 0.38 })); put(b.gold, PCB.gold); put(b.tin, PCB.tin); put(b.body, plastic(PCB.body, { roughness: 0.62 })); put(b.cer, plastic(PCB.cer)); put(b.silk, plastic(PCB.silk)); parent.add(G); return G;
}
