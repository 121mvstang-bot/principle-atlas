// 3D 畫面保護：每一幀出錯時不讓整個畫面停住；WebGL 失效（GPU 記憶體不足、分頁被回收）時提示重新載入。
// 用法：guardLoop(renderer, canvas, () => { …每一幀… });
export function guardLoop(renderer, canvas, frame) {
  let errs = 0, lost = false, note = null;
  const show = (msg) => {
    if (!note) {
      note = document.createElement('button');
      note.type = 'button';
      note.className = 'loop-note';
      note.style.cssText = 'position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);z-index:20;padding:10px 16px;border:1px solid var(--line,#ccc);border-radius:8px;background:var(--panel,#fff);color:var(--ink,#111);font:inherit;font-size:.9rem;cursor:pointer;box-shadow:0 2px 10px rgba(0,0,0,.15)';
      note.addEventListener('click', () => location.reload());
      (canvas.parentElement || document.body).appendChild(note);
    }
    note.textContent = msg;
  };
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault(); lost = true;
    if (canvas.dataset.glParked) return;   // 太久沒看，由 js/core/gl-pool.js 主動釋放；回到這一頁會自動恢復
    show('3D 畫面暫停（瀏覽器回收了繪圖資源）・點這裡重新載入');
  });
  canvas.addEventListener('webglcontextrestored', () => { lost = false; if (note) { note.remove(); note = null; } });
  renderer.setAnimationLoop(() => {
    if (lost) return;
    try { frame(); }
    catch (e) {
      errs++;
      if (errs <= 3) console.error('[3D] 畫面更新錯誤', e);
      if (errs === 30) show('3D 畫面發生錯誤・點這裡重新載入');
    }
  });
}
