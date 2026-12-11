// 原理圖鑑｜汽車（Lamborghini Countach）「自動講解」腳本（播放器：js/topics/mach-tour.js；12/11 使用者需求 #4，先做第 1 章，同曳引機 tractor-tour.js）
// 鍵 = 步驟序號（0 = 1.2 整車與動力流、15 = 1.1 認識 Countach）；值 = host => cue 陣列（host 見 car-lab.js 的 tourHost）
// 字幕：短句、口語、避免拗口；每句 4–6 秒；內容只用該節說明欄已有的文字與數據。
// 座標：車身座標，1 單位 = 0.1 m；+x 車頭、+y 上、+z 車身右側（剖開的一側）；後軸 x = 0、前軸 x = 24.5。
//   引擎曲軸 x ≈ 1.6–8.3、y = 4.4；離合器 x ≈ 8.4；變速箱 x ≈ 9.5–13；輸出軸往後到差速器 x = 0、y = 2.9；兩側水箱 x = 4.4、z = ±7。

export const BTN = '<button type="button" class="tool-btn tour-go" data-tour aria-label="自動講解：播放這一節的導覽動畫"><span aria-hidden="true">▶</span> 自動講解</button>';

const ENGINE = ['engine', 'valve', 'fuel', 'cooling', 'electric', 'ignition'];   // 同 car-lab.js SYSV.engine
const SYSV = { engine: ENGINE, drive: ['drive'], chassis: ['wheel', 'steer', 'susp', 'chassis'], body: ['body'] };
const OVER = [[30, 20, 44], [11, 4, 0]];    // 1.2 的整車鏡頭（同 STEPS[0].shot）
const WIDE = [[44, 17, 44], [13, 4, 0]];    // 1.1 的整車鏡頭（同 STEPS[15].shot）

// 說明欄捲到某個元素（只捲說明欄自己，不捲整頁；同 tractor-tour.js）
function scrollTo(H, sel) {
  const el = H.info.querySelector(sel); if (!el) return;
  const d = el.closest('details'); if (d && !d.open) d.open = true;
  const r = el.getBoundingClientRect(), b = H.info.getBoundingClientRect();
  H.info.scrollTo({ top: H.info.scrollTop + r.top - b.top - Math.max(12, (b.height - r.height) / 2),
    behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}
// 1.1「看一個系統」分段鈕：只改按鈕外觀（系統顯示由講解的 iso 控制），離開這一句就還原成實際的選擇
function segPick(H, k) {
  const v = k || H.sysV();
  H.info.querySelectorAll('.seg[data-lab="sysV"] [data-v]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === v)));
}
// 1.2：講解中掛 1 檔（橘色＝正在傳力的齒輪），離開這一句還原原本的檔位
function gearOne(A, on) {
  if (on) { A._gear0 = A.host.getGear(); A.host.gear('1'); }
  else if (A._gear0 != null) { A.host.gear(A._gear0); A._gear0 = null; }
}

export const SCRIPTS = {
  // ---------- 1.2 整車與動力流 ----------
  0: H => [
    { dur: 4.5, shot: OVER, iso: null, look: 'real', sub: '這一節看整台車的配置，還有動力怎麼走。' },
    { dur: 5, shot: [[-8, 14, 20], [5, 5, 0]], iso: ENGINE, hl: 'p:v12:活塞', sub: 'V12 引擎縱向放在座艙後方，這叫中置引擎。' },
    { dur: 5, shot: [[22, 13, 22], [9.5, 4, 0]], iso: ['drive', 'engine'], hl: 'p:gearbox:輸入軸', sub: '變速箱卻放在引擎前方，在兩個座椅之間。' },
    { dur: 4.5, shot: [[15, 9, 14], [8.4, 4.4, 0]], hl: 'p:clutch:離合器摩擦片', sub: '動力從曲軸出來，先經過離合器。' },
    { dur: 6, shot: [[19, 11, 16], [11.2, 3.8, 0]], ui: '#c-gear', action: gearOne, sub: '再往前進入五速變速箱。橘色的是正在傳力的齒輪。' },
    { dur: 5.5, shot: [[7, 8, 15], [4.5, 3, 0]], hl: 'p:gearbox:輸出軸（穿過油底殼往後）', action: gearOne, sub: '接著，輸出軸穿過油底殼，把動力折回後方。' },
    { dur: 5.5, shot: [[-14, 20, 24], [2, 3, 0]], iso: ['drive', 'wheel'], hl: 'g:crown', action: gearOne, sub: '最後到盤形齒輪和差速器，再到兩個後輪。' },
    { dur: 5.5, shot: [[-22, 26, 14], [4.5, 4.8, 0]], iso: ['cooling', 'engine'], hl: 'p:cooling:右水箱', sub: '冷卻水從引擎流到左右兩側的水箱。水箱旁邊有電動風扇。' },
    { dur: 5, shot: OVER, iso: null, sub: '和曳引機比：曳引機的引擎在車頭，這台在座艙後方。' },
    { dur: 5.5, shot: [[0, 12, 20], [6, 4.8, 0]], iso: ENGINE, sub: '引擎是 60° V12 汽油引擎，排氣量 3,929 cc。' },
    { dur: 5, sub: '最大功率 375 bhp，在每分鐘 8,000 轉時。' },
    { dur: 5, shot: [[13, 6, 62], [13, 4, 0]], iso: null, sub: '乾重只有 1,065 公斤。我們的 Fiat 311R 曳引機約 1,420 公斤。' },
    { dur: 5.5, shot: [[-26, 14, 44], [1, 3, 4]], hl: 'm:tyreRR', sub: '注意：3D 車殼是 25th Anniversary 版，輪胎比較寬。' },
    { dur: 5.5, shot: [[0, 12, 20], [6, 4.8, 0]], iso: ['engine', 'drive'], sub: '引擎和傳動是依 LP400 規格做的教學模型，不是實車內構。' },
    { dur: 3.5, shot: OVER, iso: null, sub: '接下來，介紹這一頁怎麼用。' },
    { dur: 5.5, ui: '#carlegend', action: (A, on) => { if (A.narrow()) A.q('#carlegend').classList.toggle('open', on); },
      sub: '這是系統目錄。點章名，只顯示那個系統；點小節，打開說明欄。' },
    { dur: 5.5, ui: '#carpanel', panel: true, sub: '說明欄放每一節的內容。上面是按鈕和滑桿，下面是原理說明。' },
    { dur: 5.5, shot: [[15, 15, 17], [5, 5.5, 0]], pt: [5, 7, 1.2], hl: 'p:v12:活塞', sub: '在 3D 模型上點一下零件，就會看到它的介紹。' },
    { dur: 5, shot: OVER, ui: '#mlook [data-v="sys"]', look: 'sys', sub: '外觀可以切換。「分色」用顏色區分各個系統。' },
    { dur: 5, ui: '#mlook [data-v="flow"]', look: 'flow', sub: '「流體」只看燃油、空氣、冷卻水和油的流動。' },
    { dur: 4, ui: '#mlook [data-v="real"]', look: 'real', sub: '「實際外觀」用接近實車的顏色。' },
    { dur: 6, ui: '#mset-c|.mset-c .mset-btn', action: (A, on) => A.host.settings(on),
      sub: '「⚙ 顯示設定」可以調引擎轉速和播放速度，也能隱藏車殼。' },
    { dur: 5, ui: '#car-drive', sub: '按「駕駛模式」，就能用鍵盤開這台車。' },
    { dur: 5.5, ui: '#car-reset', sub: '拖曳畫面可以旋轉模型。看亂了，按「重設視角」就能回來。' },
    { dur: 3.5, shot: OVER, sub: '講解到這裡。現在換你試試看。' } ],

  // ---------- 1.1 認識 Countach：中置 V12 跑車 ----------
  15: H => { const seg = k => `#carinfo .seg[data-lab="sysV"] [data-v="${k}"]`, pick = k => (A, on) => segPick(A.host, on ? k : null);
    const tl = k => `#carinfo .tl li:nth-child(${k})`, at = k => (A, on) => on && scrollTo(A.host, `.tl li:nth-child(${k})`);
    return [
      { dur: 4.5, shot: WIDE, iso: null, look: 'real', sub: '這是 Lamborghini Countach，1974 年開始量產。' },
      { dur: 5, shot: [[13, 6, -80], [13, 4, 0]], sub: '車身低矮，是楔形的外形。設計師是 Bertone 的 Marcello Gandini。' },
      { dur: 5, shot: [[40, 18, -48], [16, 6, -4]], look: 'sys', hl: 'm:doorL', sub: '車門往上掀開，叫做剪刀門。' },
      { dur: 5, shot: [[-8, 14, 22], [5, 5, 0]], iso: ENGINE, look: 'real', hl: 'p:v12:活塞', sub: 'V12 引擎縱向放在座艙後方。' },
      { dur: 5, sub: '車名裡的 LP，意思就是「縱置、後中置」。' },
      { dur: 5, shot: WIDE, iso: null, sub: 'Countach 這個名字，來自義大利皮埃蒙特方言的驚嘆詞。' },
      { dur: 5, ui: '#carinfo .seg[data-lab="sysV"]', panel: true, action: (A, on) => on && scrollTo(A.host, '.seg[data-lab="sysV"]'), sub: '說明欄的按鈕，可以只看一個系統。' },
      { dur: 4.5, shot: [[-8, 16, 26], [5, 5, 0]], iso: SYSV.engine, ui: seg('engine'), action: pick('engine'), sub: '按「引擎」，只看引擎和它周邊的系統。' },
      { dur: 4.5, shot: [[16, 12, 20], [7, 3.6, 0]], iso: SYSV.drive, ui: seg('drive'), action: pick('drive'), sub: '按「傳動」，只看離合器、變速箱和差速器。' },
      { dur: 4.5, shot: WIDE, iso: SYSV.chassis, ui: seg('chassis'), action: pick('chassis'), sub: '按「底盤」，只看轉向、懸吊和車輪。' },
      { dur: 4.5, iso: SYSV.body, ui: seg('body'), action: pick('body'), sub: '按「車身」，只看車身與座艙。' },
      { dur: 5, iso: null, sub: '汽車和曳引機的系統一樣：引擎、傳動、轉向和車輪。' },
      { dur: 5.5, shot: [[2, 12, 50], [13, 4, 0]], sub: '差別在設計目標。曳引機要低速大牽引力，跑車要輕、要快。' },
      { dur: 5.5, ui: tl(1), panel: true, action: at(1), sub: '再看一點歷史。Ferruccio Lamborghini 先做曳引機，1948 年成立曳引機公司。' },
      { dur: 4.5, ui: tl(2), panel: true, action: at(2), sub: '1963 年，汽車公司成立。' },
      { dur: 5, ui: tl(3), panel: true, action: at(3), sub: '1971 年，Countach 原型車在日內瓦車展發表。' },
      { dur: 5.5, shot: WIDE, ui: tl(5), panel: true, action: at(5), sub: '1974 到 1978 年，量產型 LP400 生產了約 150 到 157 台。' },
      { dur: 5, ui: tl(5), panel: true, action: at(5), sub: '這一頁的引擎和傳動數據，都以 LP400 為準。' },
      { dur: 5, ui: tl(6), panel: true, action: at(6), sub: '1990 年停產，各版本合計約 1,983 台。' },
      { dur: 4, shot: WIDE, sub: '講解到這裡。按說明欄的按鈕，自己看看各個系統吧。' } ]; },
};
