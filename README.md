# 行程集錦 Travel Journal（密碼保護版）

純靜態網站，丟到 GitHub Pages 就能用。行程內容經過 AES-GCM 加密，沒有密碼只會看到一個密碼框。

```
travel-journal/
├─ index.html              # 外殼
├─ sw.js                   # 離線快取
├─ manifest.webmanifest    # 加到主畫面用的名稱與圖示
├─ assets/
│  ├─ style.css
│  ├─ unlock.js            # 密碼鎖：解開後才載入 app.js
│  ├─ app.js               # 集錦牆 + 行程頁 + 地圖 + 旅行模式 + 出發準備 + 旅遊書
│  ├─ icons/               # 主畫面圖示
│  └─ vendor/              # Leaflet 1.9.4、html2pdf.js 0.10.2（含授權檔，不經 CDN）
├─ data/
│  └─ trips.enc.js         # ★ 加密後的行程資料（上傳的就是這個）
├─ tools/
│  └─ set-password.html    # 在自己電腦上開，用來產生 trips.enc.js
├─ tests/
│  └─ walkthrough.js       # 自動走查（自編假資料）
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
| 導航、給司機看、出發準備 | 見下面「選填欄位」 |
| 新增一趟旅程 | 複製整個 `{ ... }` 區塊，改 `slug` 與內容 |

沒有 `private/trips.js` 也能改：在 `tools/set-password.html` 選「現有的 trips.enc.js」，輸入目前的密碼，再加上更新包（見下面）。

### 選填欄位

都可以不填，沒填時該功能會退回較簡單的樣子。

| 欄位 | 格式 | 用途 |
|---|---|---|
| `spots[]`、`food[]` 的 `ko`、`addr`、`ll`、`llOk` | 韓文名、韓文地址、`[緯度, 經度]`、座標核對過才填 `true` | 導航按鈕、「給司機看」 |
| `hotelPlace`、`airportPlace` | `{name, ko, addr, ll, llOk}` | 旅行模式的飯店、機場按鈕 |
| `days[].items` 的第 4 個元素 | `["時間","內容",false,{name, ko, addr, ll, llOk}]` | 指定這一站導航去哪裡，優先於從文字猜測 |
| `prep` | `[{id, title, daysBefore 或 due, opens, note, url}]` | 出發準備清單 |

- `countryCode` 是 `KR` 時，Naver 按鈕依序判斷（其他國家只有 Google 地圖）：
  1. 有 `ll` 而且 `llOk: true` →「Naver 導航」，直接導航到座標
  2. 有 `ko` →「Naver 搜尋」，用韓文名搜尋
  3. 有 `ll` →「Naver 導航（約略位置）」
  4. 都沒有 → 只有「Google 地圖」
- `llOk` 請在地圖上確認座標真的是那個地點（最好是入口）才填，不然會直接導航到錯的地方。
- 有 `ko` 或 `addr` 就會有「給司機看」。
- 沒指定第 4 個元素時，會用內容文字裡**最早出現**的景點或餐廳（含 `alias`）當目的地。
- `prep` 的 `due`、`opens` 是 `YYYY-MM-DD`；`daysBefore` 是出發前幾天，會跟著頁面上的出發日變動。`note`、`url`、`opens` 選填。`id` 不要重複，改掉 `id` 等於換一個新項目，原本的勾選會不見。
- 沒有 `prep`（或是空清單）時顯示程式內建的通用項目。行程結束後不顯示這一節。

```js
prep:[
  {id:"insurance", title:"買旅平險", daysBefore:3},
  {id:"ticket", title:"預約門票", due:"2030-03-05", opens:"2030-02-20", url:"https://example.com/"}
]
```

### 更新包

一個 JSON 檔，在 `tools/set-password.html` 套用後再加密。畫面會列出套用了哪些、哪些找不到（找不到的會略過）。
**更新包裡是沒加密的行程內容，用完就刪，不要放進 repo。**

```json
{
  "v": 1,
  "slug": "seoul-test",
  "set": { "hotelPlace": { "name": "測試飯店", "ko": "테스트호텔", "ll": [37.56, 126.98], "llOk": true } },
  "places": [{ "list": "spots", "match": "漁港市場", "set": { "ko": "테스트시장" } }],
  "itemNav": [{ "day": 2, "match": "車站", "nav": { "name": "測試車站", "ll": [37.55, 126.97] } }],
  "replace": [{ "path": "tips", "day": 1, "find": "舊文字", "with": "新文字" }]
}
```

- `set`：整個欄位換掉。
- `places`：`list` 是 `spots` 或 `food`；`match` 要和名稱完全相同，或去掉括號後相同。去掉括號後對到多個不同地點時不會套用，請寫完整名稱。換了 `ll` 但沒寫 `llOk` 時，原本的 `llOk` 會拿掉。
- `itemNav`：那一天內容包含 `match` 的每一站都會套用。
- 最外層有不認得的欄位時會列在「略過」。
- `replace`：`path` 是 `tips`、`items` 或 `alerts`；`day` 選填，不寫就是每一天；純文字比對，出現幾次就換幾次。

---

## 離線使用

解鎖後畫面會顯示「離線版準備中…」，變成「已可離線使用」就可以了。

1. iPhone 用 Safari 打開網站 →「分享」→「加入主畫面」。
2. 從主畫面圖示打開，**再輸入一次密碼**（和 Safari 不共用資料），勾「記住這台裝置」。
3. 出發前開飛航模式試一次。

有網路時一律先抓最新版，大約 4 秒沒回應才用手機裡存的。地圖底圖不會存，離線時只看得到標記。

**改網站程式時**（`assets/`、`index.html`），把 `sw.js` 的 `V`、`index.html` 和 `assets/unlock.js` 裡的 `?v=` 換成同一個新值。只換 `data/trips.enc.js` 不必改。

## 測試

```
NODE_PATH=$(npm root -g) node tests/walkthrough.js
```

需要全域安裝的 Playwright（含 Chromium）。用自編的假行程走過導航、離線、出發準備、頂欄和密碼工具，不會讀真正的行程檔。截圖存在 `/tmp/tj/shots`，可用環境變數 `SHOTS` 改位置。這個 repo 是公開的，測試資料不可以放真實行程。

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
- **手機旅行模式**：全螢幕單日檢視，自動跳到今天，每個點可開 Naver 地圖（韓國）或 Google 地圖導航。
- **記住這台裝置**：解鎖後密碼存在瀏覽器的 localStorage，同一台裝置下次免輸入。換裝置或清掉瀏覽器資料就要重打。出發準備的勾選也存在 localStorage，不會跨裝置同步。
