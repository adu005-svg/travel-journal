# 行程集錦 Travel Journal（密碼保護版）

純靜態網站，丟到 GitHub Pages 就能用。行程內容經過 AES-GCM 加密，沒有密碼只會看到一個密碼框。

```
travel-journal/
├─ index.html              # 外殼
├─ assets/
│  ├─ style.css
│  ├─ unlock.js            # 密碼鎖：解開後才載入 app.js
│  └─ app.js               # 集錦牆 + 行程頁 + 地圖 + 旅行模式 + 旅遊書
├─ data/
│  └─ trips.enc.js         # ★ 加密後的行程資料（上傳的就是這個）
├─ tools/
│  └─ set-password.html    # 在自己電腦上開，用來產生 trips.enc.js
├─ private/
│  └─ trips.js             # ★ 沒加密的原始資料，只留在本機，不會上傳
├─ robots.txt              # 擋搜尋引擎
├─ .gitignore              # 排除 private/
└─ .nojekyll
```

---

## 第一次設定

1. **設密碼**：用瀏覽器打開 `tools/set-password.html`（雙擊即可），選 `private/trips.js`，輸入密碼兩次，按「產生」。
2. 把下載到的 `trips.enc.js` 放進 `data/`。
3. 確認 `data/` 裡**沒有** `trips.js`（那是沒加密的）。
4. commit & push，約一分鐘後生效。

## 之後要改行程

1. 改 `private/trips.js`（欄位對照見下表）。
2. 重開 `tools/set-password.html` 產生新的 `trips.enc.js`（密碼可以沿用，也可以換）。
3. 覆蓋 `data/trips.enc.js`，commit & push。

| 要改什麼 | 改哪裡 |
|---|---|
| 出發／回程日 | `start`、`end` |
| 每天的行程 | `days[].items`，格式 `["時間","內容"]` |
| 提醒框 | `days[].tips`，`type` 填 `info`（綠）或 `warn`（紅） |
| 景點（含地圖標記） | `spots[]`，`ll` 是 `[緯度, 經度]` |
| 美食表 | `food[]`，`rate` 是 1–5 顆星 |
| 預算預設值 | `budget` |
| 新增一趟旅程 | 複製整個 `{ ... }` 區塊，改 `slug` 與內容 |

---

## 這個密碼保護能擋到什麼程度

**能擋的**：沒有密碼的人打開網址只會看到密碼框。加密資料雖然是公開檔案，但沒有密碼解不開。`robots.txt` 和 `noindex` 讓搜尋引擎不收錄。

**擋不到的**：

- 這是純前端加密，密文任何人都下載得到。**密碼太短可以離線暴力破解**，所以請用 12 碼以上或一句好記的中文短句。金鑰推導用 PBKDF2-SHA256 跑 60 萬次，每試一次都要花時間，但不是無限的。
- 知道密碼的人就能看到全部內容，也能把密碼轉給別人。
- **git 歷史會留底**。如果這個 repo 以前推過沒加密的 `trips.js`，光是刪檔沒有用，舊的 commit 還讀得到。要徹底清掉，最省事的做法是刪掉整個 repo 重新建一個。

要真正的存取控制（指定 email 才能進），得搬到 Cloudflare Pages + Access，或 GitHub Enterprise。

---

## 地圖

底圖依序嘗試：OSM（法國）→ OSM 官方 → HOT → OpenTopoMap → Esri 衛星空照，哪個先成功用哪個，全部失敗才退回示意圖。

不用 Google／Esri 街道圖，是因為韓國法規禁止精細地圖資料輸出境外，放大會變成「Map data not yet available」；不用 CARTO 是因為現在需要 API key，沒 key 會有浮水印。

## 其他

- **下載旅遊書**：html2pdf.js 在瀏覽器端產生 PDF，不會送到伺服器。
- **手機旅行模式**：全螢幕單日檢視，自動跳到今天，每個點可開 Google 地圖導航。
- **記住這台裝置**：解鎖後密碼存在瀏覽器的 localStorage，同一台裝置下次免輸入。換裝置或清掉瀏覽器資料就要重打。
