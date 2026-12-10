// 原理圖鑑｜3D 縮放限制（各 3D 頁共用）
// 問題：滾輪一直往外拉，模型會縮到只剩一個小點，讀者找不回來。
// 做法：記住「程式設定的視角距離」（開場、切換步驟、重設視角時鏡頭被程式移動到的距離）當基準，
//       使用者最多只能拉到基準的 k 倍遠；滾輪靈敏度降低。使用者自己縮放時基準不變，所以不會越拉越遠。
// 用法：limitZoom(controls, canvas)；在建立 OrbitControls、設定好初始鏡頭之後呼叫一次即可（包住 controls.update）。
export function limitZoom(controls, canvas, { k = 3, speed = 0.6 } = {}) {
  if (!controls || controls._zoomLimited) return;
  controls._zoomLimited = true;
  controls.zoomSpeed = speed;
  const cam = controls.object, hardMax = controls.maxDistance;   // 原本各頁設定的上限仍然有效（取較小者）
  let lastUser = -1e9, prev = null, base = null;
  const mark = () => { lastUser = performance.now(); };
  const el = canvas || controls.domElement;
  for (const ev of ['wheel', 'pointerdown', 'pointermove', 'touchstart', 'touchmove']) el.addEventListener(ev, e => { if (ev !== 'pointermove' || e.buttons) mark(); }, { passive: true });
  const upd = controls.update.bind(controls);
  controls.update = (...a) => {
    const d = cam.position.distanceTo(controls.target);
    // 使用者 1.5 秒內沒有操作、距離卻變了 → 是程式移動鏡頭（步驟切換、重設），更新基準
    if (base === null || (performance.now() - lastUser > 1500 && prev !== null && Math.abs(d - prev) > 1e-4)) base = d;
    prev = d;
    controls.maxDistance = Math.min(hardMax, Math.max(base * k, controls.minDistance * 2));
    return upd(...a);
  };
}
