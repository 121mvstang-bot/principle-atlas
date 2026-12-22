// 原理圖鑑｜引擎頁的即時小圖：一張畫布畫一條（或數條）曲線，圓點跟著引擎走；上一次的曲線留成灰線方便比較
const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
export function makeChart(cv, o) {
  // o：{ x: [x0, x1], y: [y0, y1], xl, yl 軸名, xt, yt 刻度陣列, fmtX, fmtY, zones: [[a, b, 顏色, 文字]] }
  const st = { ...o, lines: [], dots: [], marks: [] };
  function draw() {
    const w = cv.clientWidth, h = cv.clientHeight, r = Math.min(devicePixelRatio, 2); if (!w || !h) return;
    if (cv.width !== Math.round(w * r) || cv.height !== Math.round(h * r)) { cv.width = Math.round(w * r); cv.height = Math.round(h * r); }
    const g = cv.getContext('2d'); g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, w, h);
    const ink = css('--ink'), mut = css('--muted'), ln = css('--line'), L = st.pad || 36, B = 22, T = 20, Rr = 10, X = x => L + (x - st.x[0]) / (st.x[1] - st.x[0]) * (w - L - Rr), Y = y => h - B - (y - st.y[0]) / (st.y[1] - st.y[0]) * (h - B - T);
    st.X = X; st.Y = Y; st.inv = px => st.x[0] + (px - L) / (w - L - Rr) * (st.x[1] - st.x[0]);
    g.font = '10.5px "IBM Plex Mono", monospace'; g.lineWidth = 1;
    for (const z of st.zones || []) { g.globalAlpha = z[4] || 0.13; g.fillStyle = z[2]; g.fillRect(X(z[0]), T, X(z[1]) - X(z[0]), h - B - T); g.globalAlpha = 1; if (z[3]) { g.fillStyle = mut; g.textAlign = 'center'; g.textBaseline = 'top'; g.fillText(z[3], (X(z[0]) + X(z[1])) / 2, T + 3); } }
    g.strokeStyle = ln; g.fillStyle = mut; g.textBaseline = 'middle'; g.textAlign = 'right';
    for (const y of st.yt) { g.beginPath(); g.moveTo(L, Y(y)); g.lineTo(w - Rr, Y(y)); g.stroke(); g.fillText(st.fmtY ? st.fmtY(y) : y, L - 5, Y(y)); }
    g.textBaseline = 'alphabetic'; for (const x of st.xt) { g.textAlign = x === st.x[0] ? 'left' : x === st.x[1] ? 'right' : 'center'; g.fillText(st.fmtX ? st.fmtX(x) : x, X(x), h - 7); }
    if (st.y[0] < 0) { g.strokeStyle = mut; g.beginPath(); g.moveTo(L, Y(0)); g.lineTo(w - Rr, Y(0)); g.stroke(); }
    g.textAlign = 'left'; g.fillStyle = mut; g.font = '500 10.5px "Noto Sans TC", sans-serif'; g.fillText(st.yl, 4, 12); g.textAlign = 'right'; g.fillText(st.xl, w - Rr, 12);
    g.save(); g.beginPath(); g.rect(L, T - 6, w - L - Rr + 4, h - B - T + 8); g.clip();
    for (const l of st.lines) { if (!l || !l.pts || l.pts.length < 2) continue; g.globalAlpha = l.a || 1; if (l.fill) { g.fillStyle = l.fill; g.beginPath(); l.pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](X(p[0]), Y(p[1]))); g.closePath(); g.fill(); }
      g.strokeStyle = l.c === 'ink' ? ink : l.c; g.lineWidth = l.w || 2; g.lineJoin = 'round'; g.setLineDash(l.dash || []); g.beginPath(); l.pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](X(p[0]), Y(p[1]))); g.stroke(); g.setLineDash([]); g.globalAlpha = 1; }
    for (const m of st.marks) { g.strokeStyle = m.c || mut; g.lineWidth = 1.4; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(X(m.x), T); g.lineTo(X(m.x), h - B); g.stroke(); g.setLineDash([]); if (m.t) { g.fillStyle = m.c || mut; g.textAlign = X(m.x) > w * 0.7 ? 'right' : 'left'; g.fillText(m.t, X(m.x) + (X(m.x) > w * 0.7 ? -4 : 4), T + (m.dy || 10)); } }
    g.restore();
    for (const d of st.dots) { if (!d) continue; const x = X(Math.max(st.x[0], Math.min(st.x[1], d.x))), y = Y(Math.max(st.y[0], Math.min(st.y[1], d.y))); g.beginPath(); g.arc(x, y, 5, 0, 7); g.fillStyle = d.c === 'ink' ? ink : d.c || '#e8590c'; g.fill(); g.lineWidth = 2; g.strokeStyle = css('--bg'); g.stroke(); if (d.t) { g.fillStyle = ink; g.textAlign = x > w * 0.7 ? 'right' : 'left'; g.fillText(d.t, x + (x > w * 0.7 ? -9 : 9), Math.max(T + 4, y - 7)); } }
  }
  return Object.assign(st, { draw });
}
