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
2. 用手機打開該網址：
   - 首次開啟時，`src/worker.js` 會**自動在 D1 資料庫建立資料表並寫入預設示範局**，無需任何手動 SQL 操作。
   - 點進「**📍 場地與規則**」→「**✏️ 編輯資訊**」，把實際場地地址、收費和群規改好儲存。
   - 刪掉不需要的示範局，點「**＋ 開新局**」建立本週的真實開局日期。
3. 將這個網址貼到「**Everbiu BG 約戰交流區**」的**群組簡介**或**置頂訊息**中：
   - 群友點開連結輸入一次暱稱，之後每次打開即可一鍵報名、修改到達時間、一鍵轉場。
   - 報名完還可點「**📋 分享到 WhatsApp → 💬 轉發到 WhatsApp**」，一鍵把最新整齊名單貼回群組。

---

## 後續更新與進階功能

- **自動更新**：日後只要修改 GitHub 倉庫裡的程式碼並 Push，Cloudflare 會自動重新部署。
- **自訂網域（選配）**：如果日後買了網域並託管於 Cloudflare，可在 Worker 的 **Settings → Domains & Routes** 綁定自己的短網址（例如 `bg.yourdomain.com`）。
- **本機開發測試**：
  ```bash
  npm install
  npm test        # 執行介面測試
  npm run dev     # 本機啟動 Wrangler 預覽
  ```
