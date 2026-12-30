# Everbiu BG 約戰交流區 — Cloudflare Workers + D1 雲端桌遊約局看板

零建置步驟、完全運行於 Cloudflare 免費額度內的桌遊約局網頁系統（前端靜態資源 ＋ 後端 REST API ＋ Cloudflare D1 SQLite 共用資料庫），直接透過 **GitHub → Cloudflare** 自動部署。

## 檔案結構

```text
everbiu-bg-cloudflare/
├── wrangler.jsonc     # Cloudflare Workers 與 D1 資料庫設定
├── package.json       # 專案指令與 Wrangler 依賴
├── schema.sql         # D1 資料表結構參考（首次開啟會自動建表，無需手動執行）
├── .gitignore
├── src/
│   └── worker.js      # Cloudflare Worker 後端 API 與自動初始化邏輯
├── public/
│   ├── index.html     # 手機優先預約看板頁面
│   ├── styles.css     # 響應式樣式
│   └── app.js         # 前端互動、報名／轉場／場地編輯、一鍵分享 WhatsApp
└── tests/
    └── worker.test.js # 自動化介面測試
```

---

## 詳細部署步驟（GitHub ＋ Cloudflare，全程免費、無需本機安裝 CLI）

### 第一步：在 Cloudflare 新建 D1 資料庫（用來儲存全群共用的約局名單）

1. 登入 [Cloudflare Dashboard](https://dash.cloudflare.com/)。
2. 左側選單進入 **Storage & Databases** → **D1 SQL database**。
3. 點擊 **Create**（建立資料庫）：
   - **Database name**：填寫 `everbiu-bg-db`
   - **Location**：選擇 `Asia-Pacific (APAC)`（離香港最近，速度最快）
   - 點擊 **Create**。
4. 建立成功後，在資料庫詳情頁複製 **Database ID**（一串類似 `a1b2c3d4-xxxx-xxxx-xxxx-xxxxxxxxxxxx` 的 UUID）。

---

### 第二步：把完整檔案上傳到 GitHub

1. 打開 `wrangler.jsonc`，將裡面的預留文字替換成你剛才複製的 **Database ID**：
   ```jsonc
   "database_id": "貼上你的_D1_DATABASE_ID"
   ```
2. 登入 [GitHub](https://github.com/)，點擊右上角 **+** → **New repository**：
   - 倉庫名稱例如：`everbiu-bg-booking`
   - 選擇 Public 或 Private 皆可（Cloudflare 兩者都支援）
   - 點擊 **Create repository**。
3. 將 `everbiu-bg-cloudflare/` 資料夾內的所有檔案上傳到該倉庫（可用 Git 推送，或直接在 GitHub 網頁點 **uploading an existing file** 拖入上傳）：
   ```bash
   cd everbiu-bg-cloudflare
   git init
   git branch -M main
   git add .
   git commit -m "Initial Everbiu BG Cloudflare booking app"
   git remote add origin https://github.com/<你的用戶名>/everbiu-bg-booking.git
   git push -u origin main
   ```

---

### 第三步：在 Cloudflare 連結 GitHub 自動部署

1. 回到 [Cloudflare Dashboard](https://dash.cloudflare.com/) → 左側進入 **Compute (Workers)** → **Workers & Pages**。
2. 點擊 **Create**（建立）→ 選擇 **Import a repository**（從 GitHub 匯入倉庫）→ 授權並選擇剛建立的 `everbiu-bg-booking` 倉庫。
3. 在建置設定頁面核對以下項目：
   - **Project name**：`everbiu-bg-booking`
   - **Build command**：留空（不需要打包建置！）
   - **Deploy command**：保留預設的 `npx wrangler deploy`
   - **Root directory**：保持預設 `/`
4. 點擊 **Save and Deploy**（儲存並部署），等待約 30 秒即可完成！

---

### 第四步：驗證上線並放進 WhatsApp 群組

1. 部署完成後，Cloudflare 會分配一個免費 HTTPS 網址，例如：
   `https://everbiu-bg-booking.<你的子域>.workers.dev`
2. 用手機或電腦打開該網址：
   - 首次開啟時，`src/worker.js` 會**自動在 D1 資料庫建立所有資料表（含 `sessions`、`games`、`members`、`matches`、`match_results`）並寫入預設示範資料**，無需任何手動 SQL 操作。
   - **🎲 遊戲資料庫**：進入「遊戲資料庫」分頁，可自由新增或編輯常玩桌遊（設定建議人數、分類，以及「高分勝出」或「低分勝出」計分規則）。
   - **👥 人員資料庫（以 WhatsApp 群組電話為基準）**：每位群友以標準化 WhatsApp 電話號碼（如 `+852 9123 4501`）作為唯一識別基準。若已串接 Railway WhatsApp Bot，Bot 會自動把群組內的成員電話批次同步至 `members` 資料表；亦可在網頁版手動新增／修改群友顯示暱稱。
   - **🏆 對局紀錄（網頁版專屬記局）**：為確保資料一致性，**記局僅限在網頁版進行**（已取消 WhatsApp Chatbot 記局指令）。點擊「＋ 網頁記局」時，系統會強制對應「遊戲資料庫」內的遊戲與「人員資料庫」內的 WhatsApp 群友電話，並依該遊戲的高／低分規則自動計算勝出者（👑）與個人勝場統計。
   - 點進「**📍 場地與分享**」→「**✏️ 編輯場地資訊**」，把實際場地地址、收費和群規改好儲存。
3. 將這個網址貼到「**Everbiu BG 約戰交流區**」的**群組簡介**或**置頂訊息**中：
   - 群友點開連結在頂部選擇自己的 WhatsApp 電話身分，即可一鍵報名、修改到達時間、一鍵轉場，以及在打完牌後直接於網頁版記錄對局分數。
   - 報名或記局後還可點「**📍 場地與分享 → 💬 轉發到 WhatsApp**」，一鍵把最新整齊名單貼回群組。

---

## 後續更新與進階功能

- **📚 BoardGameGeek（BGG）收藏自動同步（僅「已擁有（Owned）」的主遊戲）**：
  - `wrangler.jsonc` 已預設帳號 `BGG_USERNAME = "hkwayne1984"` 與每日自動排程（Cron `0 20 * * *`，即香港時間每日凌晨 04:00），系統只會抓取「已擁有（`own=1`）」且排除擴充（`excludesubtype=boardgameexpansion`）的主遊戲，並以 `bgg_id` 自動去重更新，絕不破壞既有對局戰績與高低分設定。
  - **啟用每日自動同步**：登入 BGG 前往 [boardgamegeek.com/applications](https://boardgamegeek.com/applications) 免費登記非商業個人應用 → 獲批後產生 Bearer Token → 在 Cloudflare Worker 的 **Settings → Variables and Secrets** 新增 Secret `BGG_API_TOKEN` 即可啟用每日自動同步及網頁「🔄 同步 BGG 已擁有主遊戲」按鈕。
  - **免 Token 即時匯入（等待審批期間可用）**：在 BGG 收藏頁下載 `collection.csv`，直接於網頁版「🎲 遊戲資料庫」點擊「**📄 匯入 BGG CSV（免 Token）**」即可一秒匯入全部已擁有主遊戲。
- **🧩 記錄對局支援可選填「擴充／備註」欄**：於網頁版記局選擇主遊戲後，可直接在下方「擴充／備註（選填）」填入該場遊玩的擴充（例如：海員擴充、5–6 人擴充）或其他對局說明，系統會同步顯示於網頁戰績卡及 WhatsApp `/戰績` 查詢結果。
- **與 Railway WhatsApp Bot 自動同步群組電話**：在 Railway Bot 設定 `CLOUDFLARE_API_URL` 指向此 Cloudflare 網址後，Bot 會透過 `POST /api/members/sync` 自動將 WhatsApp 群組內的成員電話同步進 D1 人員資料庫。
- **自動更新**：日後只要修改 GitHub 倉庫裡的程式碼並 Push，Cloudflare 會自動重新部署。
- **自訂網域（選配）**：如果日後買了網域並託管於 Cloudflare，可在 Worker 的 **Settings → Domains & Routes** 綁定自己的短網址（例如 `bg.yourdomain.com`）。
- **本機開發測試**：
  ```bash
  npm install
  npm test        # 執行介面與資料庫關聯測試
  npm run dev     # 本機啟動 Wrangler 預覽
  ```
