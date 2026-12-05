// 原理圖鑑｜大型模型資料檔（js/data/*-glb.js、model.js：內容是 window.X="base64"）的按需讀取
// - 用 fetch 下載，才拿得到進度（給讀取進度條用）；同一個檔案只下載一次（不論 ?v= 參數）。
// - 下載完直接把字串指定給 window.X（不用 eval，CSP 嚴格的主機也能用）；格式不符或 fetch 失敗時，退回一般 <script> 載入。
// - 進度：window 上的 'asset-progress' 事件，detail = { key, loaded, total, done }；ASSET.state(url) 取目前狀態。
// - 無人機大模型（約 7 MB）以前在 index.html 同步載入，會擋住所有 module；現在只有進 #drone、首頁無人機封面、
//   以及感測器／飛控／通訊／機架原理頁要用時才呼叫 ASSET.drone()。
(function () {
  const jobs = {}, st = {};
  const keyOf = u => String(u).split('?')[0].replace(/^\.\//, '');
  const emit = k => dispatchEvent(new CustomEvent('asset-progress', { detail: Object.assign({ key: k }, st[k]) }));
  const viaTag = src => new Promise((ok, bad) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => bad(new Error('無法載入 ' + src)); document.head.appendChild(s); });
  const RE = /^window\.([A-Za-z_$][\w$]*)\s*=\s*"([A-Za-z0-9+/=]*)"\s*;?\s*$/m;
  async function viaFetch(src, k) {
    const r = await fetch(src); if (!r.ok) throw new Error(r.status + ' ' + src);
    const total = +r.headers.get('content-length') || 0; st[k] = { loaded: 0, total, done: false };
    let text;
    if (r.body && r.body.getReader) {
      const rd = r.body.getReader(), parts = []; let n = 0;
      for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; st[k].loaded = n; emit(k); }
      const all = new Uint8Array(n); let o = 0; for (const p of parts) { all.set(p, o); o += p.length; }
      text = new TextDecoder().decode(all);
    } else text = await r.text();
    const m = RE.exec(text);
    if (!m) return viaTag(src);
    window[m[1]] = m[2];
  }
  window.ASSET = {
    script(src) {
      const k = keyOf(src);
      if (!jobs[k]) jobs[k] = viaFetch(src, k).catch(() => viaTag(src)).then(() => { st[k] = Object.assign(st[k] || { loaded: 1, total: 1 }, { done: true }); emit(k); });
      return jobs[k];
    },
    state: src => st[keyOf(src)] || null,
    // 無人機整機模型（window.DRONE_GLB_B64）：讀到才 resolve，讀不到 reject（呼叫端用程序模型或不顯示）
    DRONE: 'js/data/model.js',
    drone() { return window.DRONE_GLB_B64 ? Promise.resolve() : this.script(this.DRONE).then(() => { if (!window.DRONE_GLB_B64) throw new Error('無人機模型沒有資料'); }); },
  };
})();
