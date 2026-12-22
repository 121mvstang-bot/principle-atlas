// 原理圖鑑｜WebGL 資源管理（在 three.js 之前載入）
// 瀏覽器同時只允許約 16 個 WebGL context，超過時會把最早的強制關掉。這裡最多保留 MAX 個：
// 再多就把最久沒看的先歇著（loseContext），回到那一頁時自動恢復（restoreContext）。模型、鏡頭、步驟都在 JS 裡，不會重來；
// three.js 收到 webglcontextrestored 後會自己把幾何與貼圖重新上傳。各頁不必寫任何程式。
// 畫布出現或消失由 IntersectionObserver 判斷；新的 WebGLRenderer 由 three.js 的 __THREE_DEVTOOLS__ observe 事件得知。
(() => {
  const MAX = 6, all = new Map();   // canvas → { ext, t（最後一次看到的時間）, on（畫面上看得到）, parked, want }
  const HOOK = window.__THREE_DEVTOOLS__ ||= new EventTarget();
  const alive = () => [...all.values()].filter(e => !e.parked).length;
  function trim() {
    const idle = [...all.values()].filter(e => !e.parked && !e.on && e.ext).sort((a, b) => a.t - b.t);
    while (alive() > MAX && idle.length) park(idle.shift());
  }
  function park(e) { e.parked = true; e.cc = e.r.getClearColor({ copy: c => c.clone() }); e.ca = e.r.getClearAlpha();   // three.js 恢復時會把底色重設成黑色
    e.canvas.dataset.glParked = '1'; e.ext.loseContext(); }
  function wake(e) { if (e.lost) { e.want = false; e.ext.restoreContext(); } else e.want = true; }   // loseContext 的事件還沒到：等它到了再恢復
  const io = new IntersectionObserver(es => { for (const x of es) { const e = all.get(x.target); if (!e) continue; e.on = x.isIntersecting; e.t = performance.now(); if (e.on && e.parked) wake(e); } trim(); });
  HOOK.addEventListener('observe', ev => {
    const r = ev.detail; if (!r || !r.isWebGLRenderer || all.has(r.domElement)) return;
    const canvas = r.domElement, e = { canvas, r, ext: r.getContext().getExtension('WEBGL_lose_context'), t: performance.now(), on: true, parked: false, lost: false, want: false }; all.set(canvas, e);
    canvas.addEventListener('webglcontextlost', () => { e.lost = true; if (!e.parked) GLPOOL.forced++; if (e.want) setTimeout(() => wake(e), 0); });
    canvas.addEventListener('webglcontextrestored', () => { e.lost = e.parked = e.want = false; delete canvas.dataset.glParked; r.setClearColor(e.cc, e.ca); window.dispatchEvent(new Event('resize')); if (window.__machDirty) window.__machDirty(); trim(); });
    io.observe(canvas); trim();
  });
  const GLPOOL = window.GLPOOL = { MAX, alive, forced: 0, list: () => [...all.values()].map(e => ({ id: e.canvas.id, parked: e.parked, on: e.on })) };   // forced：不是我們關的次數（應為 0）
  // 還沒真的要畫之前不建立 WebGL：先記下設定，第一次用到（render 等）才建立並補上設定。給一載入就要寫 const renderer 的頁面（js/drone/scene.js）
  window.lazyRenderer = (canvas, make) => {
    let r = null; const set = new Map(), KEEP = ['setPixelRatio', 'setClearColor', 'setSize'];
    const real = () => { if (!r) { r = make(); for (const [k, [fn, a]] of set) fn ? r[k](...a) : r[k] = a; } return r; }, get = k => { const v = real()[k]; return typeof v === 'function' ? v.bind(r) : v; };
    return new Proxy({}, {
      get(_, k) { if (r) return get(k); if (k === 'domElement') return canvas; if (KEEP.includes(k)) return (...a) => { set.set(k, [true, a]); };
        if (k === 'setAnimationLoop') return f => { const loop = t => { requestAnimationFrame(loop); f(t); }; requestAnimationFrame(loop); }; return get(k); },
      set(_, k, v) { if (r) r[k] = v; else set.set(k, [false, v]); return true; },
    });
  };
})();
