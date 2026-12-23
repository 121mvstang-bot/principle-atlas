// 原理圖鑑｜曳引機「自動講解」腳本（播放器：js/topics/mach-tour.js；12/11 使用者需求 #4，先做第 1 章給使用者看）
// 鍵 = 步驟序號（0 = 1.2 本機與操作方式、13 = 1.1 認識曳引機）；值 = host => cue 陣列（host 見 tractor-lab.js 的 tourHost）
// 字幕：短句、口語、避免拗口；每句 4–6 秒。shot 為車身座標 [位置, 目標]（同 STEPS[].shot、OUTS[].shot）。

export const BTN = '<button type="button" class="tool-btn tour-go" data-tour aria-label="自動講解：播放這一節的導覽動畫"><span aria-hidden="true">▶</span> 自動講解</button>';

const ENGINE = ['engine', 'engacc', 'valve', 'fuel', 'cooling', 'electric'];
const OVER = [[6, 7, 27], [-8, -1.5, 0]];   // 1.2 的整機鏡頭

// 1.1 說明欄的教具照片（同「牽引／動力輸出軸／液壓舉升」分段鈕，但不改 LAB.out：鏡頭與系統由講解控制）
function outPic(H, k) {
  H.info.querySelectorAll('.tr-out[data-k]').forEach(el => { el.hidden = el.dataset.k !== (k || H.out() || 'none'); });
  H.info.querySelectorAll('.seg[data-lab="out"] [data-v]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === (k || H.out()))));
}
// 說明欄捲到某個元素（只捲說明欄自己，不捲整頁）
function scrollTo(H, sel) {
  const el = H.info.querySelector(sel); if (!el) return;
  const d = el.closest('details'); if (d && !d.open) d.open = true;
  const pn = el.closest('.p2-pane'); if (pn && pn.hidden) { const t = pn.parentElement.querySelector(`[data-mt="${pn.dataset.pane}"]`); if (t) t.click(); }   // 「更多」的分頁
  const r = el.getBoundingClientRect(), b = H.info.getBoundingClientRect();
  H.info.scrollTo({ top: H.info.scrollTop + r.top - b.top - Math.max(12, (b.height - r.height) / 2),   // 捲到說明欄中間（上方有固定的章節列）
    behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}

export const SCRIPTS = {
  // ---------- 1.2 本機：Fiat 311R 教具與操作方式 ----------
  0: H => [
    { dur: 4.5, shot: OVER, iso: null, look: 'real', sub: '這是實驗室的 Fiat 311R 曳引機教具。' },
    { dur: 5, shot: [[16, 9, 20], [-8, -1.5, 0]], sub: '它大約 1959 年出廠，只有後輪會出力，約 30 匹馬力。' },
    { dur: 5, shot: [[-4, 5, 24], [-8, -1.8, 0]], sub: '教具的右半邊剖開了，可以看到裡面的零件。' },
    { dur: 5, shot: [[1.5, 3.2, 15.5], [-3.95, -1.5, 0]], iso: ENGINE, hl: 'm:cut_engine', sub: '最前面是引擎。它是四缸柴油引擎，用水冷卻。' },
    { dur: 4.5, shot: [[-6.6, 3.2, 10.5], [-8.4, -2.6, 0]], iso: ['drive'], hl: 'm:cut_gear', sub: '動力先經過離合器，再進入變速箱。' },
    { dur: 5, shot: [[-9.1, 3, 8.5], [-11.9, -2.5, 0.4]], iso: ['drive', 'wheel'], hl: 'm:cut_rear', sub: '接著到後橋。差速器把動力分給左右後輪。' },
    { dur: 4.5, shot: [[-26, 4, 15], [-15.5, -1.8, 0]], iso: ['hitch'], hl: 'm:liftarm', sub: '車尾是液壓舉升，用來抬起農具。' },
    { dur: 3.5, shot: OVER, iso: null, sub: '接下來，介紹這一頁怎麼用。' },
    { dur: 5.5, ui: '#trlegend', action: (A, on) => { if (A.narrow()) A.q('#trlegend').classList.toggle('open', on); },
      sub: '這是系統目錄。點章名，只顯示那個系統；點小節，打開說明欄。' },
    { dur: 5.5, ui: '#trpanel', panel: true, sub: '右邊這一欄是說明。讀完一小段，就動手拉滑桿、按按鈕試試看。' },
    { dur: 5.5, shot: [[4, 5.5, 21], [-4.5, -1.2, 0]], pt: [-4.2, 0.2, 1.0], hl: 'm:cut_engine', sub: '在 3D 模型上點一下零件，就會看到它的介紹和教具照片。' },
    { dur: 5, shot: OVER, ui: '#mlook [data-v="sys"]', look: 'sys', sub: '外觀可以切換。「分色」用顏色區分各個系統。' },
    { dur: 5, ui: '#mlook [data-v="flow"]', look: 'flow', sub: '「流體」只看燃油、空氣、冷卻水和油的流動。' },
    { dur: 4, ui: '#mlook [data-v="real"]', look: 'real', sub: '「實際外觀」接近教具本來的顏色。' },
    { dur: 6, ui: '#mset-t|.mset-t .mset-btn', action: (A, on) => A.host.settings(on),
      sub: '「⚙ 顯示設定」可以調引擎轉速、放慢動畫，或蓋上引擎蓋。' },
    { dur: 5.5, ui: '#tr-drive', sub: '按「駕駛模式」，就能用鍵盤開曳引機，還能掛農具下田。' },
    { dur: 5.5, ui: '#tr-reset', sub: '拖曳畫面可以旋轉模型。看亂了，按「重設視角」就能回來。' },
    { dur: 3.5, shot: OVER, sub: '講解到這裡。現在換你試試看。' } ],

  // ---------- 1.1 認識曳引機：用途與歷史 ----------
  13: H => { const O = H.outs, seg = k => `#trinfo .seg[data-lab="out"] [data-v="${k}"]`, pic = k => (A, on) => outPic(A.host, on ? k : null);
    return [
      { dur: 4, shot: [[10, 8, 36], [-8, -2, 0]], iso: null, sub: '這台是曳引機，專門在田裡出力。' },
      { dur: 4.5, shot: [[2, 12, 30], [-8, -2, 0]], sub: '它本身不會耕田，後面掛什麼農具，就做什麼事。' },
      { dur: 4, shot: [[-34, 10, 22], [-13, -2, 0]], sub: '引擎的動力，從三條路送出去。' },
      { dur: 5, shot: O.tow.shot, iso: O.tow.iso, ui: seg('tow'), action: pic('tow'), sub: '第一條是牽引。後輪推著地面，拉動犁或拖車。' },
      { dur: 5.5, shot: [[-9.1, 3, 10], [-11.9, -2.5, 0.4]], ui: seg('tow'), action: pic('tow'), sub: '動力經過離合器、變速箱和差速器，最後到後輪。' },
      { dur: 4.5, shot: O.pto.shot, iso: O.pto.iso, ui: seg('pto'), action: pic('pto'), hl: 'm:rear_box', sub: '第二條是動力輸出軸，簡稱 PTO。' },
      { dur: 6, ui: seg('pto'), action: pic('pto'), sub: '車尾的轉軸帶動旋耕機或割草機。標準轉速是每分鐘 540 轉。' },
      { dur: 4, shot: O.lift.shot, iso: O.lift.iso, ui: seg('lift'), action: pic('lift'), hl: 'm:liftarm', sub: '第三條是液壓舉升。' },
      { dur: 6, ui: seg('lift'), action: pic('lift'), sub: '油缸推動舉升臂，把掛在車尾的農具抬起或放下。' },
      { dur: 5.5, shot: [[10, 8, 36], [-8, -2, 0]], iso: null, ui: '#trinfo .tl-pic li:nth-child(1)', panel: true, action: (A, on) => on && scrollTo(A.host, '.tl-pic li:nth-child(1)'),
        sub: '再看一點歷史。1892 年，美國出現早期的汽油曳引機。' },
      { dur: 5, ui: '#trinfo .tl-pic li:nth-child(2)', panel: true, action: (A, on) => on && scrollTo(A.host, '.tl-pic li:nth-child(2)'), sub: '1917 年，Ford 大量生產，曳引機變便宜了。' },
      { dur: 5.5, ui: '#trinfo .tl-pic li:nth-child(4)', panel: true, action: (A, on) => on && scrollTo(A.host, '.tl-pic li:nth-child(4)'),
        sub: '三點懸吊是 Ferguson 想出來的，後來各家都照著做。' },
      { dur: 5.5, shot: [[14, 3, 16], [-6, -2, 0]], ui: '#trinfo .tl-pic li:nth-child(6)', panel: true, action: (A, on) => on && scrollTo(A.host, '.tl-pic li:nth-child(6)'),
        sub: '本頁的 Fiat 311R，是 1950 年代後期的小型曳引機。' },
      { dur: 4, shot: [[10, 8, 36], [-8, -2, 0]], sub: '講解到這裡。點上面的按鈕，自己看看三條動力路線吧。' } ]; },
};
