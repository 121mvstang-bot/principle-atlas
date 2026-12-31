// 原理圖鑑｜曳引機 7.1 出車前檢查（五油三水）：點一樣，鏡頭過去、畫一個圈。和汽車 1.3（cross-check.js）同一套分類
// host：{ THREE, P, info, q, camera, reduce, here(), fly(shot), markDirty() }
export const ITEMS = [   // k：1 自己看、2 自己看，但要用工具打開、0 這台沒有
  { g: 0, t: '機油', k: 1, l: '機油尺', p: [-4.55, -2.75, 0.75], shot: [[-1.6, -1.2, 7.2], [-4.4, -2.5, 0.5]], d: '油尺插在引擎右側的下方，拔出來擦乾、插到底再拔，看油痕在哪裡。柴油引擎的機油用沒多久就黑了，顏色深不代表壞掉。' },
  { g: 0, t: '齒輪油', k: 2, l: '變速箱與後橋', p: [-9.6, -1.0, 0], shot: [[-5.6, 4.6, 9.0], [-10.2, -1.6, 0]], d: '變速箱、後橋和液壓舉升器共用同一池油。油少了，齒輪會磨，農具也會抬不起來。要旋開螺塞才看得到油面（推測）。' },
  { g: 0, t: '煞車油', k: 0, l: '煞車拉桿', p: [-8.1, -1.8, 1.9], shot: [[-4.6, 0.6, 7.6], [-8.4, -2.0, 1.2]], d: '這台沒有。煞車踏板後面接的是鐵拉桿，要檢查的是左右踏板的高低有沒有一樣。' },
  { g: 0, t: '方向機油', k: 2, l: '轉向機', p: [-7.6, -0.6, 0.2], shot: [[-4.6, 1.8, 6.4], [-7.4, -0.5, 0]], iso: ['steer', 'pedal'], d: '方向盤底下的轉向機裡是一小盒齒輪油，不是油壓助力用的那種。它平常不會少，少了多半是油封在漏。' },
  { g: 0, t: '柴油', k: 1, l: '油箱蓋', p: [-3.9, 1.75, 0], shot: [[0.4, 5.6, 6.4], [-3.9, 1.1, 0]], d: '油箱在引擎正上方，旋開蓋子就看得到。不要用到見底，空氣跑進油管，引擎會熄火，還要把空氣放掉才發得動。' },
  { g: 1, t: '水箱水', k: 1, l: '水箱', p: [-0.75, 1.2, 0], shot: [[4.6, 4.4, 6.0], [-1.0, 0.5, 0]], d: '水箱在最前面。等引擎涼了再開蓋，水面要蓋過裡面的散熱管。順便看前面的網子有沒有被草屑塞住。' },
  { g: 1, t: '電瓶水', k: 1, l: '電瓶（左右各一）', p: [-6.4, 0.65, 0], shot: [[-9.6, 4.4, 6.4], [-6.0, -0.2, 0]], iso: ['electric', 'engine'], d: '兩顆電瓶在油箱後面。老式的可以打開蓋子，水面低於極板就加蒸餾水，不能加自來水。免加水的就只看接頭。' },
  { g: 1, t: '雨刷水', k: 0, l: '沒有擋風玻璃', p: [-6.4, 3.0, 0], shot: [[-15.5, 6.5, 9.5], [-6.8, 1.4, 0]], d: '這台沒有。它沒有駕駛室，也就沒有擋風玻璃和雨刷。' },
];
const COL = ['#868e96', '#e8590c', '#1971c2'];
export function createTrCheck(h) {
  const { THREE, P, info } = h; let k = 0, t0 = performance.now(), was = false;
  const mat = new THREE.MeshBasicMaterial({ color: COL[1], transparent: true, depthTest: false }), g = new THREE.Group(), a = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.055, 10, 44), mat), b = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.03, 8, 44), mat);
  for (const m of [a, b]) { m.renderOrder = 9; m.raycast = () => {}; g.add(m); } g.visible = false; P.add(g); const qp = new THREE.Quaternion(), wp = new THREE.Vector3();
  // 機油尺：抓著環往上拔，尖端沾著機油，看得到上下兩條刻線（外形示意）
  const D = ITEMS[0].p, rod = new THREE.Group(), pull = new THREE.Group(); let lift = 0; rod.position.set(...D); rod.visible = false; P.add(rod); rod.add(pull);
  pull.add(h.M(new THREE.TorusGeometry(0.13, 0.03, 8, 24).translate(0, 0.16, 0), '#f2b705', 'engine'), h.M(new THREE.CylinderGeometry(0.022, 0.022, 0.72, 8).translate(0, -0.3, 0), '#c9cdd1', 'engine'), h.M(new THREE.BoxGeometry(0.075, 0.46, 0.02).translate(0, -0.8, 0), '#c9cdd1', 'engine'), h.M(new THREE.BoxGeometry(0.08, 0.3, 0.026).translate(0, -0.88, 0), '#3b2510', 'engine'));
  for (const y of [-0.7, -0.94]) pull.add(h.M(new THREE.BoxGeometry(0.1, 0.018, 0.034).translate(0, y, 0), '#f1f3f5', 'engine'));
  // 3D 裡直接操作：拔機油尺；點車上的位置就換到那一樣；水箱還熱的時候開蓋會噴蒸氣
  function hands(grab, hot) {
    grab.add('20.0', { at: () => [[D[0], D[1] + 0.16 + lift, D[2] + lift], [D[0], D[1] - 0.3 + lift, D[2] + lift]], when: () => k === 0, r: 0.3, tip: '拔機油尺', ar: 0.4, glow: () => [pull], get: () => lift / 1.3, set: v => { lift = v * 1.3; }, path: v => [D[0], D[1] + 1.3 * v, D[2] + 1.3 * v] },
      { at: () => [ITEMS[5].p], when: () => k === 5, r: 0.45, tip: '開水箱蓋', press() { S.cap = true; const T = hot(); for (let i = 0; i < (T > 60 ? 26 : 3); i++) grab.puff(ITEMS[5].p, { v: [0, 1.6 + Math.random() * 1.6, 0.2], c: '#a9b8c6', s1: T > 60 ? 0.4 : 0.12, T: 1.6, spread: 0.5 }); } },
      ...ITEMS.map((o, j) => ({ at: () => [o.p], when: () => k !== j, r: 0.35, press() { info.querySelector(`[data-trck="${j}"]`)?.click(); } }))); }
  const S = { all: new Set([0]), cap: false };   // 給說明欄打勾用
  const html = () => h.ex('20.0', `${[['五油', 0], ['三水', 1]].map(([n, i]) => `<div class="crx-chk"><b>${n}</b>${ITEMS.map((o, j) => o.g === i ? `<button type="button" data-trck="${j}" class="k${o.k}" aria-pressed="${j === k}">${o.t}</button>` : '').join('')}</div>`).join('')}
    <div class="crx-key"><span style="--c:${COL[1]}"><i></i>自己看</span><span style="--c:${COL[2]}"><i></i>要用工具打開</span><span style="--c:${COL[0]}"><i></i>這台沒有</span></div>
    <p class="crx-d" id="trck-d" aria-live="polite"><b>${ITEMS[k].t}</b>　${ITEMS[k].d}</p>`);
  info.addEventListener('click', e => { const x = e.target.closest('[data-trck]'); if (!x || !h.here()) return; k = +x.dataset.trck; S.all.add(k); info.querySelectorAll('[data-trck]').forEach(y => y.setAttribute('aria-pressed', String(y === x))); h.q('trck-d').innerHTML = `<b>${ITEMS[k].t}</b>　${ITEMS[k].d}`; h.iso(ITEMS[k].iso || null); h.fly(ITEMS[k].shot); h.markDirty(); });
  return { state: () => ({ lift, cap: S.cap, seen: S.all.size }), hands, html, iso: () => ITEMS[k].iso || null, shot: () => ITEMS[k].shot, labels: () => [[ITEMS[k].l, [ITEMS[k].p[0], ITEMS[k].p[1] + 0.15, ITEMS[k].p[2]]]],
    update() { const on = h.here(); if (g.visible !== on) { g.visible = on; h.markDirty(); } rod.visible = on && k === 0; pull.position.set(0, lift, lift); if (!on) { lift = 0; S.cap = false; S.all = new Set([k]); return; } const o = ITEMS[k]; g.position.set(...o.p); g.parent.getWorldQuaternion(qp).invert(); g.quaternion.copy(qp).multiply(h.camera.quaternion); mat.color.set(COL[o.k]); g.scale.setScalar(h.camera.position.distanceTo(g.getWorldPosition(wp)) * 0.052); const u = h.reduce ? 0.4 : ((performance.now() - t0) / 1250) % 1; b.scale.setScalar(1 + u * 0.9); if (!h.reduce) h.markDirty(); } };
}
