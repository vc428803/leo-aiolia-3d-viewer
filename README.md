# 獅子座群島｜3D 動態島

用 Three.js 建造的可編輯六角群島。獅子宮的石台上站著用 Meshy Image to 3D 生成的艾奧里亞，保留原始 PBR 貼圖。

[公開展示](https://vc428803.github.io/leo-aiolia-3d-viewer/) · [角色模型](https://vc428803.github.io/leo-aiolia-3d-viewer/character.html)

## 老師驗收

第一次開啟網站或離線繳交版會看到[新手操作教學](https://vc428803.github.io/leo-aiolia-3d-viewer/?help=1)。提示會指向實際的地圖、按鈕和編輯面板，可跳過，或從上方「教學」再次開啟。

[12 關作業導覽](https://vc428803.github.io/leo-aiolia-3d-viewer/?guide=1) 可依序查看或跳關，展開原始提示詞，並操作示範。第一關與匯出關卡使用實際繳交場景。中間關卡使用示範群島，關閉導覽會回到原本的作品。

## 操作

- 拖曳旋轉、滾輪或雙指縮放。點選島嶼或雷達圓點，鏡頭會飛近並顯示資訊。
- 環島導覽依序造訪各島。自由航海可用 WASD 或方向鍵開船，按 Esc 回到全景。
- 點右上角「開啟編輯器」來修改島嶼、環境和航道。電腦和手機橫放時可在右側編輯。手機直放時，底部面板會保留上方地圖預覽，可按「展開」增加表單空間。存檔和匯出固定在面板底部。存檔會寫入目前瀏覽器，復原與重做支援 Ctrl+Z 和 Ctrl+Y。
- 匯出 HTML 會封裝目前場景、Three.js 和 GLB。下載的檔案可直接以瀏覽器離線開啟，預設為訪客模式。
- 繳交版第一次開啟時使用檔案內的場景。進入編輯模式後可將草稿存到同一瀏覽器，也可再次匯出給其他人。

## 課堂繳交

執行 `npm run submission` 可在 `island-submission/` 取得可直接開啟的 `island_v1.html` 至 `island_v12.html`。這些版本依關卡逐步開啟編輯、環境、訪客導覽和匯出功能。繳交檔預設為 `學號_3D動態島.html`。執行 `npm run submission -- 你的學號` 可直接產出符合檔名規範的訪客版。若要繳交自己的島嶼編輯結果，請在網頁使用「匯出 HTML」，再把檔名中的「學號」換成實際學號。

使用 `npm run verify:worksheet` 可用 Chrome 無痕模式驗收公開版和離線繳交版。加上 `-- --local` 可先測本機預覽。Chrome 安裝在其他位置時，可設定 `CHROME_BINARY`。

## 本機預覽

在安裝 Node.js 的環境執行 `node serve.mjs`，再開啟 <http://127.0.0.1:8080/>。

修改 `island-app.js` 或 `island-world.js` 後，執行 `npm ci` 安裝依賴，再以 `npm run build` 更新 `island.bundle.js`。

## 靜態部署

GitHub Pages 直接從 `main` 發布。動態島、角色檢視器與離線版載入 `leo-aiolia-web.glb`。這份輕量副本保留模型幾何，以 1536 px 色彩貼圖、1280 px 法線貼圖和 1024 px 金屬度／粗糙度貼圖降低傳輸量。角色檢視器提供下載原始的 `leo-aiolia.glb`。

執行 `npm run optimize:model` 可從原始 GLB 再生輕量副本。用 `npm run verify:worksheet -- --local --benchmark` 可在本機用 Chrome 量測桌面與手機尺寸的繪圖呼叫次數、畫格率和模型傳輸量。

`leo-aiolia-meshy-front.png` 是生成模型所用的正面參考圖。角色出自《聖鬥士星矢》，此專案為非官方展示。
