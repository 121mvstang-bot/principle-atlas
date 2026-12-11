# 原理圖鑑

用可以旋轉、剖開的 3D 模型，看懂機器內部怎麼運作。

線上版：https://121mvstang-bot.github.io/principle-atlas/

## 內容

- 無人機：螺旋槳、無刷馬達、電子調速器、電池、感測器、飛控與通訊，共 10 章
- 曳引機：以 Fiat／Someca 640 剖切教具為本，介紹柴油引擎、傳動、液壓舉升與三點懸吊，共 6 章
- 汽車：以 Lamborghini Countach LP400 為例，介紹 V12 引擎、中置佈局與五速手排，共 6 章

## 使用

建議用電腦版的 Chrome、Edge 或 Firefox 開啟。手機也能看，但模型較大，第一次載入要等一下。

在自己電腦上執行（需要 Python 3）：

```bash
python -m http.server 8000
```

再開啟 http://localhost:8000 。直接雙擊 index.html 會被瀏覽器擋住，模型載不出來。

## 技術

純靜態網頁，不需要建置。3D 使用 three.js 0.170，從 jsDelivr 載入。

## 來源與授權

第三方模型、照片與數據的來源列在網站右上角「設定 → 來源與授權」。曳引機零件照片為實驗室剖切教具，2026-11-25 拍攝。

自行撰寫的程式、文字與圖片保留所有權利，見 [LICENSE](LICENSE)；第三方素材依各自授權使用。Lamborghini、Countach、Fiat、Someca 為各自所有者的商標，本網站僅供教學，與上述公司無關。

國立臺灣大學生物機電工程學系 LMAL 實驗室
