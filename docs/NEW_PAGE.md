# 新增元件頁或理論頁

第 2 層（元件）與第 3 層（理論）共用同一個骨架 `js/topics/lab-kit.js`，完整範例是 `js/topics/torque-lab.js`。內容與視覺標準以 SKILL 為準，這裡只寫接線。

先判斷層級：換一台機器還成立 → 元件；換一個元件還成立 → 理論；只在這台成立 → 留在系統頁。

## 1. 登錄（四處）

1. `js/data/topics.js`
   - `VIEWS` 加一筆：`clutch: { name: '離合器', layer: 2 }`。路由與麵包屑自動產生。
   - 要在首頁有卡片，`TOPICS` 也加一筆（`layer`、`thumb`、`blurb`、`keys`）。
2. `js/core/concepts.js`
   - 元件已在清單：補 `page: 'clutch:0'` 和 `theory: ['friction']`。
   - 新的元件或理論：加一筆，`出現處` 列出用到它的系統小節。
   - 系統頁那一節的膠囊、本頁的「出現在」、首頁與目錄的元件清單都由這裡產生。
3. `js/core/toc.js` 的 `SUB`：小步名稱。
4. `index.html`：加區塊與程式（`id` 前綴自訂，不和別頁重複）。

```html
<section class="view mlab" data-view="clutch">
  <div class="stage mstage">
    <canvas id="clcanvas" class="lab-canvas" aria-label="離合器 3D 模型"></canvas>
    <div class="stage-title"><h1>離合器</h1></div>
  </div>
  <aside class="info mpanel"><div class="info-scroll" id="clinfo" aria-live="polite"></div></aside>
</section>
<!-- … -->
<script type="module" src="js/topics/clutch-lab.js?v=1370"></script>
```

外部模型或照片另外登錄在 `js/core/credits.js`。

## 2. 頁面程式

```js
import * as THREE from 'three';
import { createLab, firstVisit, plot, fmt, ctl, box, res, gloss } from './lab-kit.js?v=1370';

const s = { F: 200 };                               // 全頁狀態
const STEPS = [{
  s: '短名', t: '小步標題',                          // 短名放在步驟列，4 字以內
  prob: '一行講這一步要解決的問題。',
  html: () => `<p class="lead">一兩句講清楚因果。</p>
    ${box(ctl('cl-f', '壓緊力', 0, 400, 5))}
    ${res([['cl-t', '可傳遞扭矩']])}`,               // 結果卡最多兩張
  adv: { has: '進階：公式、符號表', html: () => `<div class="fx"><span class="main">T = …</span></div>${gloss([['T', '扭矩（torque，N·m）：…']])}` },
  src: ['<a href="…">來源</a>'],
}];

firstVisit('clutch', () => {                        // 第一次進到這一頁才建立 WebGL 與模型
const lab = createLab({
  view: 'clutch', canvas: 'clcanvas', info: 'clinfo', concept: 'clutch',
  eyebrow: '元件 · 傳動', title: '離合器', steps: STEPS,
  shot: k => ({ c: [0, 0, 0], w: 8, h: 5, dir: [0.25, 0.2, 1] }),   // 這一步要看到的中心與寬高
  enter(k, lab) {                                                    // 切到第 k 步：切換圖層、綁定控制項
    lab.bind('cl-f', () => s.F, v => `${fmt(v)} N`, v => { s.F = v; });
  },
  tick(dt, lab) { lab.put('cl-t', `${fmt(s.F * 0.1)} N·m`); return false; },   // 每幀；有東西在動才回傳 true
});
const disc = lab.mesh(new THREE.CylinderGeometry(2, 2, 0.2, 48), '#f2a33a');   // toon＋描邊
lab.drag(disc, { move: p => { s.F = p.x * 100; lab.sync(); } });               // 直接拖 3D；sync() 讓滑桿跟上
lab.label('摩擦片', disc);
lab.start();
});
```

`shot`、`enter`、`tick` 在 `lab.start()` 之後才會被呼叫，模型放在它前面建立即可。

- 剖切：`lab.mesh(…, { cut: true })` 的零件由 `lab.setCut([平面…])` 切開，切面自動補色（幾何必須是封閉實體）。
- 折線圖：`<canvas class="lab-cv" id="…">` 加 `plot(lab.q('…'), { x, y, s: [{ p, c }] })`。完整例子見 `clutch-lab.js`。
- 一頁 4–6 小步、一個持續存在的模型；換步只切圖層與鏡頭。
- 齒數可變的齒輪用 `js/topics/gear-geo.js`；曳引機的 CAD 齒輪用 `tr-cad.js` 的 `loadDrivetrain()`。
- 公式只放 `adv`。

## 3. 連結

- 跳轉：任何元素加 `data-goto="網址:步驟"`，例如 `data-goto="machinery:7"`（步驟序號見 `js/core/chapters.js`）。
- 序號是固定網址：改版增刪小步後，舊序號在 `js/data/topics.js` 的 `STEPS` 對照到現在的步驟或別頁（`'brake:2'` 永遠是鼓煞），其他檔案的 `data-goto` 不必改。
- 膠囊：`LINK.pills(['torque'])`；「出現在」由 `concept` 自動產生。
- 返回：跨頁跳轉後，標題上方會自動出現「← 回到曳引機 3.2」。步驟列要用 `.stepper [data-s]`（骨架已處理）。

## 4. 3D 資源

- 第一次進到那一頁才建立 3D：用 lab-kit 的頁面寫 `firstVisit`；其他頁面在 `js/core/lazy-views.js` 加一行。
- `js/core/gl-pool.js` 最多保留 6 個 WebGL context，太久沒看的先釋放，回來時自動恢復，步驟與視角不變。頁面不必寫程式；只在有變化時才重畫的頁面，要在畫布的 `webglcontextrestored` 重畫一次（lab-kit 已處理）。

## 5. 檢查

桌機 1440×860、手機 390×844 每一小步截圖；0 個頁面錯誤；從系統頁點過來再返回；目錄、搜尋找得到新頁。
