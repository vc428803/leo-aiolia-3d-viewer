# 獅子座群島｜3D 動態島

用 Three.js 建造的可編輯六角群島。獅子宮的石台上站著用 Meshy Image to 3D 生成的艾奧里亞，保留原始 PBR 貼圖。

[公開展示](https://vc428803.github.io/leo-aiolia-3d-viewer/) · [角色模型](https://vc428803.github.io/leo-aiolia-3d-viewer/character.html)

## 操作

- 拖曳旋轉、滾輪或雙指縮放。點選島嶼或雷達圓點，鏡頭會飛近並顯示資訊。
- 環島導覽依序造訪各島。自由航海可用 WASD 或方向鍵開船，按 Esc 回到全景。
- 右上角可進入編輯模式，修改島嶼、景物、建築、環境與航道。存檔會寫入目前瀏覽器。復原與重做支援 Ctrl+Z 和 Ctrl+Y。
- 匯出 HTML 會封裝目前場景、Three.js 和 GLB。下載的檔案可直接以瀏覽器離線開啟，預設為訪客模式。

## 本機預覽

在安裝 Node.js 的環境執行 `node serve.mjs`，再開啟 <http://127.0.0.1:8080/>。

修改 `island-app.js` 或 `island-world.js` 後，執行 `npm ci` 安裝依賴，再以 `npm run build` 更新 `island.bundle.js`。

## 靜態部署

GitHub Pages 直接從 `main` 發布。靜態網站需要 `index.html`、`island.bundle.js` 和 `leo-aiolia.glb`，獨立角色檢視器位於 `character.html`。

`leo-aiolia-meshy-front.png` 是生成模型所用的正面參考圖。角色出自《聖鬥士星矢》，此專案為非官方展示。
