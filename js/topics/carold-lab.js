// 原理圖鑑｜舊車與新車（#carold，讀者看到的是汽車第 5 章）：同一個情況、同一個動作，舊的和新的做法一起反應
// 每一步一個檔案（carold-1.js…），create({ lab, grab }) → { g, step, shot, enter, read, tick }。共用的車、光點、煙在 carold-kit.js；3、4 的車輛動力在 carold-drive.js
import { createLab, firstVisit } from './lab-kit.js?v=1480';
import { createGrab } from './grab.js?v=1480';
import { contactShadow } from './mach-light.js?v=1480';
import { CAR, chapter, createMenu, near } from './car-menu.js?v=1480';
import { SYS } from './car86-names.js?v=1480';
import { CHSYS } from './car86-text.js?v=1480';
import s1 from './carold-1.js?v=1480';
import s2 from './carold-2.js?v=1480';
import s3 from './carold-3.js?v=1480';
import s4 from './carold-4.js?v=1480';
import s5 from './carold-5.js?v=1480';
import s6 from './carold-6.js?v=1480';
firstVisit('carold', () => {
  const MAKE = [s1, s2, s3, s4, s5, s6], S = [], cur = () => S[lab.step], STEPS = MAKE.map(() => ({}));
  let key = '', done = [];   // 動手清單：做到就記住，換步或換情況才清掉
  const check = () => { const x = cur(), k = lab.step + (x.key ? x.key() : ''); if (k !== key) { key = k; done = []; } lab.put('co-now', x.now()); x.ok().forEach((v, i) => { if (v) done[i] = true; if (done[i]) lab.did(i); }); };
  const lab = createLab({ parts: new Proxy({}, { get: (_, id) => cur().parts[id] }), view: 'carold', canvas: 'cocanvas', info: 'coinfo', eyebrow: '系統 · 陸上動力', title: '汽車', steps: STEPS, padR: () => { const w = lab ? lab.stage.clientWidth : 0; return w > 860 ? 225 : 0; },
    panel: k => { const n = `5.${k + 1}`; return { layer: 1, goto: 'car:' + n, here: '汽車 ' + n, ...chapter(n), prev: near('5.1', -1), next: near('5.6', 1) }; }, shot: () => cur().shot(),
    enter(k) { menu.set(`5.${k + 1}`); S.forEach((x, i) => { x.g.visible = i === k; }); S.forEach((x, i) => { if (i !== k && x.leave) x.leave(); }); grab.reset(); lab.setCut([]); key = ''; cur().enter(); cur().read(lab.put); check(); }, tick(dt) { let mv = cur().tick(dt); mv = grab.tick(dt) || mv; cur().read(lab.put); check(); return mv; } });
  const menu = createMenu(document.getElementById('colegend'), { colors: CHSYS.map(c => (c || []).map(x => SYS[x].c)) }), grab = createGrab(lab); document.querySelector('.view[data-view="carold"] .crx-home').addEventListener('click', () => lab.frame()); MAKE.forEach((f, i) => { const x = f({ lab, grab }); S.push(x); Object.assign(STEPS[i], x.step, { t: CAR[4][1][i][2], s: CAR[4][1][i][1] }); x.g.visible = false; });
  lab.start(); window.CAROLD = { lab, S, grab, tri: () => lab.renderer.info.render.triangles, calls: () => lab.renderer.info.render.calls };
});
