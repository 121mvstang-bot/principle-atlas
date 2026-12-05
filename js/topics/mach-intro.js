// 原理圖鑑｜曳引機／汽車頁共用：讀取進度疊層（#mach-loading）、模型就緒後淡入、開場環繞運鏡（可略過）
// - 進度：js/core/asset-load.js 的 'asset-progress' 事件（tractor-glb.js、car-glb.js 的下載位元組）；下載完到建好模型之間顯示「建立 3D 模型」。
// - 就緒：各 lab 建好模型後呼叫 ready(m, canvas)；canvas 加上 .ready 才淡入（CSS），之前只顯示疊層，不會看到漂浮的程序零件。
// - 開場：intro(P, T, camera, controls) 回傳給 lab 的 tween（{ s, d, f, intro }）：從左前方較遠處繞到預設視角；
//   拖曳、滾輪、按鍵或按「略過開場」即結束（skip）；prefers-reduced-motion 時 lab 不呼叫。
const ov = document.getElementById('mach-loading'), txt = document.getElementById('mach-load-t'), bar = document.getElementById('mach-bar');
const skipBtn = document.getElementById('mach-skip');
const KEY = { tractor: 'js/data/tractor-glb.js', car: 'js/data/car-glb.js' }, NAME = { tractor: '曳引機', car: '汽車' };
const st = { tractor: { ready: false, err: '' }, car: { ready: false, err: '' } };
const cur = () => document.body.dataset.model === 'car' ? 'car' : 'tractor';
const MB = n => (n / 1048576).toFixed(1);
function paint() {
  if (!ov) return;
  const m = cur(), s = st[m], on = document.body.dataset.view === 'machinery' && (!s.ready || !!s.err);
  ov.classList.toggle('done', !on); ov.classList.toggle('err', !!s.err);
  if (!on) return;
  if (s.err) { txt.textContent = s.err; return; }
  const a = window.ASSET && window.ASSET.state(KEY[m]);
  if (a && a.done) { txt.textContent = `建立${NAME[m]} 3D 模型…`; bar.style.width = '90%'; }
  else if (a && a.total && a.loaded <= a.total) { txt.textContent = `載入${NAME[m]}模型 ${MB(a.loaded)}／${MB(a.total)} MB`; bar.style.width = (4 + 82 * a.loaded / a.total) + '%'; }
  else { txt.textContent = `載入${NAME[m]}模型`; bar.style.width = '4%'; }
}
addEventListener('asset-progress', paint);
addEventListener('hashchange', () => setTimeout(paint, 0));
paint();

// shown：畫面真的淡入時呼叫（第一幀含 shader 編譯可能要數百毫秒，開場運鏡從這時才開始算）
export function ready(m, canvas, err, shown) {
  st[m].ready = true; st[m].err = err || '';
  requestAnimationFrame(() => requestAnimationFrame(() => { canvas.classList.add('ready'); paint(); if (shown) shown(); }));   // 先畫好一幀再淡入
}

let skipFn = null, skipT = 0;
function endIntro() { if (skipBtn) skipBtn.hidden = true; skipFn = null; clearTimeout(skipT); }
function skip() { const f = skipFn; endIntro(); if (f) f(); }
if (skipBtn) skipBtn.addEventListener('click', skip);
// 使用者一開始操作就結束開場（不搶鏡頭）
export function bindSkip(canvas) {
  for (const ev of ['pointerdown', 'wheel']) canvas.addEventListener(ev, () => { if (skipFn) skip(); }, { passive: true });
  addEventListener('keydown', e => { if (skipFn && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) skip(); });
}
// P、T：開場結束時的鏡頭位置與目標（世界座標）；onSkip：略過時 lab 要做的事（把 tween 拿掉、鏡頭放到終點）
// obj：車身群組（曳引機 veh、汽車 car）。運鏡在車身座標裡算、每幀換回世界座標：模型剛建好的頭幾幀車身還會就定位，鏡頭要跟著
export function intro(P, T, camera, controls, onSkip, d = 2600, obj = null) {
  const inv = obj ? obj.matrixWorld.clone().invert() : null, Pl = P.clone(), Tl = T.clone(); if (inv) { Pl.applyMatrix4(inv); Tl.applyMatrix4(inv); }
  const off = Pl.clone().sub(Tl), r1 = off.length(), a1 = Math.atan2(off.x, off.z), e1 = Math.asin(Math.max(-1, Math.min(1, off.y / r1)));
  const a0 = a1 - 1.15, r0 = r1 * 1.4, e0 = Math.min(1.2, e1 + 0.3);   // 起點：繞垂直軸轉約 66°、拉遠 1.4 倍、高一點
  const f = e => { const a = a0 + (a1 - a0) * e, r = r0 + (r1 - r0) * e, el = e0 + (e1 - e0) * e;
    camera.position.set(Tl.x + r * Math.cos(el) * Math.sin(a), Tl.y + r * Math.sin(el), Tl.z + r * Math.cos(el) * Math.cos(a)); controls.target.copy(Tl);
    if (obj) { obj.updateMatrixWorld(true); camera.position.applyMatrix4(obj.matrixWorld); controls.target.applyMatrix4(obj.matrixWorld); } };
  f(0); controls.update();
  skipFn = onSkip;
  // s = Infinity：先停在起點（lab 迴圈把進度夾在 0–1），畫面淡入時 go() 才開始計時
  const tw = { s: Infinity, d, f, intro: true };
  tw.go = () => { tw.s = performance.now(); if (skipBtn) skipBtn.hidden = false; clearTimeout(skipT); skipT = setTimeout(endIntro, d + 100); };
  return tw;
}
