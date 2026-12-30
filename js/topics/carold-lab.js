// 原理圖鑑｜舊車與新車（#carold）：同一個情況、同一個動作，舊的和新的做法一起反應
// 每一步一個檔案（carold-1.js…），create({ lab, grab }) → { g, step, shot, enter, read, tick }。共用的車、光點、煙在 carold-kit.js；3、4 的車輛動力在 carold-drive.js
import { createLab, firstVisit } from './lab-kit.js?v=1460';
import { createGrab } from './grab.js?v=1460';
import { contactShadow } from './mach-light.js?v=1460';
import s1 from './carold-1.js?v=1460';
import s2 from './carold-2.js?v=1460';
import s3 from './carold-3.js?v=1460';
import s4 from './carold-4.js?v=1460';
import s5 from './carold-5.js?v=1460';
import s6 from './carold-6.js?v=1460';
firstVisit('carold', () => {
  const MAKE = [s1, s2, s3, s4, s5, s6], S = [], cur = () => S[lab.step], STEPS = MAKE.map(() => ({}));
  const lab = createLab({ view: 'carold', canvas: 'cocanvas', info: 'coinfo', eyebrow: '系統 · 陸上動力', title: '舊車與新車', steps: STEPS, shot: () => cur().shot(),
    enter(k) { S.forEach((x, i) => { x.g.visible = i === k; }); S.forEach((x, i) => { if (i !== k && x.leave) x.leave(); }); grab.reset(); lab.setCut([]); cur().enter(); cur().read(lab.put); }, tick(dt) { let mv = cur().tick(dt); mv = grab.tick(dt) || mv; cur().read(lab.put); return mv; } });
  const grab = createGrab(lab); MAKE.forEach((f, i) => { const x = f({ lab, grab }); S.push(x); Object.assign(STEPS[i], x.step); x.g.visible = false; });
  lab.start(); window.CAROLD = { lab, S, grab, tri: () => lab.renderer.info.render.triangles, calls: () => lab.renderer.info.render.calls };
});
