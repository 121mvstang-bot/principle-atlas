// 原理圖鑑｜各頁的 3D 程式第一次進到那一頁才載入（元件、理論新頁面用 lab-kit.js 的 firstVisit，自己處理）
// 新增：在 VIEWS 加一行。跳轉的參數存在 sessionStorage（js/core/links.js），程式載入後才取用，所以可以先跳轉再載入。
import { onFirstVisit } from './first-visit.js?v=1300';
const VIEWS = {
  motor: () => import('../topics/motor-lab.js?v=1300'), prop: () => import('../topics/prop-lab.js?v=1300'), esc: () => import('../topics/esc-lab.js?v=1300'),
  battery: () => import('../topics/battery-lab.js?v=1300'), pm: () => import('../topics/pm-lab.js?v=1300'), sensor: () => import('../topics/sensor-lab.js?v=1300'),
  control: () => import('../topics/control-lab.js?v=1300'), comms: () => import('../topics/comms-lab.js?v=1300'), vtx: () => import('../topics/vtx-lab.js?v=1300'),
  frame: () => import('../topics/frame-lab.js?v=1300'), camera: () => import('../topics/camera-lab.js?v=1300'),
};
// 同一個區塊的兩台（body[data-model]）、首頁三張封面（目前顯示的那一張才載入）
const MODELS = { tractor: () => import('../topics/tractor-lab.js?v=1300'), car: () => import('../topics/car-lab.js?v=1300') };
const HEROES = { drone: () => import('../home/drone-hero.js?v=1300'), tractor: () => import('../home/tractor-hero.js?v=1300'), car: () => import('../home/car-hero.js?v=1300') };

const run = load => load().catch(e => { console.error(e); if (window.SITE_TOAST) window.SITE_TOAST('這一頁的 3D 讀取失敗，請重新整理。'); });
for (const [v, load] of Object.entries(VIEWS)) onFirstVisit(v, () => run(load));
const done = new Set(), once = (k, load) => { if (!load || done.has(k)) return; done.add(k); run(load); };
const B = document.body, cards = [...document.querySelectorAll('.hsec[data-topic]')];
function check() {
  if (B.dataset.view === 'machinery') once('m:' + B.dataset.model, MODELS[B.dataset.model]);
  if (B.dataset.view === 'home') { const c = cards.find(x => !x.hidden); if (c) once('h:' + c.dataset.topic, HEROES[c.dataset.topic]); }
}
const mo = new MutationObserver(check); mo.observe(B, { attributes: true, attributeFilter: ['data-view', 'data-model'] });
cards.forEach(c => mo.observe(c, { attributes: true, attributeFilter: ['hidden'] })); check();
