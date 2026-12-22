// 駕駛模式的自動畫質：量真實的畫面間隔，連續太慢就降一級；只決定等級，實際改什麼由 apply(level) 做
//   等級 0 高 … n−1 低；從 start 開始。平均 > 28 ms 持續 1.5 s 降一級；一直很順（< 18 ms 持續 4 s）最多只升一次，降過就不再升，不會來回跳
export function createQuality({ levels, start, apply, key }) {
  const Q = { mode: 'auto', level: start, avg: 0 }; let warm = 1, slow = 0, fast = 0, canUp = true;
  try { const s = JSON.parse(sessionStorage.getItem(key)); if (s) { if (/^(auto|high|low)$/.test(s.mode)) Q.mode = s.mode; if (s.auto >= 0 && s.auto < levels) { Q.level = s.auto; canUp = !!s.up; } } } catch (e) { /* 私密瀏覽等情況：不記就好 */ }
  Q.now = () => Q.mode === 'high' ? 0 : Q.mode === 'low' ? levels - 1 : Q.level;
  const save = () => { try { sessionStorage.setItem(key, JSON.stringify({ mode: Q.mode, auto: Q.level, up: canUp })); } catch (e) { /* 同上 */ } };
  Q.restart = () => { warm = 1; slow = fast = Q.avg = 0; };                      // 進入駕駛、分頁切回來：前 1 秒不算
  const to = l => { Q.level = l; canUp = false; Q.restart(); save(); apply(l); };
  // ms：和上一幀的真實間隔。單次卡頓（載入農具等）最多當 60 ms，不會因為一次就降級
  Q.tick = ms => { if (Q.mode !== 'auto' || !(ms > 0)) return; const s = Math.min(ms, 250) / 1000; if (warm > 0) { warm -= s; return; }
    const v = Math.min(ms, 60); Q.avg = Q.avg ? Q.avg + (v - Q.avg) * Math.min(1, s / 0.5) : v;
    slow = Q.avg > 28 ? slow + s : 0; fast = Q.avg < 18 ? fast + s : 0;
    if (slow > 1.5) { if (Q.level < levels - 1) to(Q.level + 1); else slow = 0; } else if (fast > 4 && canUp && Q.level > 0) to(Q.level - 1); };
  Q.setMode = m => { Q.mode = m; Q.restart(); save(); apply(Q.now()); };
  return Q;
}
