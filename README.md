# 獅子座艾奧里亞 3D 展示

使用 Meshy Image to 3D 生成的角色模型。網頁可拖曳旋轉、縮放、重設視角及下載含 PBR 貼圖的 GLB。

## 本機預覽

在安裝 Node.js 的環境執行 `node serve.mjs`，再開啟 <http://127.0.0.1:8080/>。

也可以直接開啟 `index.html`，再透過網頁選擇同一資料夾內的 `leo-aiolia.glb`。檢視器從 Google CDN 載入，需連網。

## 靜態部署

將 `index.html` 和 `leo-aiolia.glb` 放在靜態網站的同一目錄。透過 HTTP 或 HTTPS 開啟時，頁面會自動載入模型。

`leo-aiolia-meshy-front.png` 是生成模型所用的正面參考圖。角色出自《聖鬥士星矢》，此專案為非官方展示。
