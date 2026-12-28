# Everbiu BG 約戰交流區 — Cloudflare Workers + D1 云端桌游约局看板

零构建步骤、完全运行在 Cloudflare 免费额度内的桌游约局网页系统（前端静态资源 + 后端 REST API + Cloudflare D1 SQLite 共享数据库），直接通过 **GitHub → Cloudflare** 自动部署。

## 档案结构

```text
everbiu-bg-cloudflare/
├── wrangler.jsonc     # Cloudflare Workers 与 D1 数据库配置
├── package.json       # 项目脚本与 Wrangler 依赖
├── schema.sql         # D1 数据表结构参考（首次访问会自动建表，无需手动执行）
├── .gitignore
├── src/
│   └── worker.js      # Cloudflare Worker 后端 API 与自动初始化逻辑
├── public/
│   ├── index.html     # 手机优先预约看板页面
│   ├── styles.css     # 响应式样式
│   └── app.js         # 前端交互、报名/转场/场地编辑、一键分享 WhatsApp
└── tests/
    └── worker.test.js # 自动化接口测试
```

---

## 详细部署步骤（GitHub + Cloudflare，全程免费、无需本机安装 CLI）

### 第一步：在 Cloudflare 新建 D1 数据库（用来保存全群共享的约局名单）

1. 登录 [Cloudflare Dashboard](https://dash.cloudflare.com/)。
2. 左侧菜单进入 **Storage & Databases** → **D1 SQL database**。
3. 点击 **Create**（创建数据库）：
   - **Database name**：填写 `everbiu-bg-db`
   - **Location**：选 `Asia-Pacific (APAC)`（离香港最近，速度最快）
   - 点击 **Create**。
4. 创建成功后，在数据库详情页复制 **Database ID**（一串类似 `a1b2c3d4-xxxx-xxxx-xxxx-xxxxxxxxxxxx` 的 UUID）。

---

### 第二步：把完整档案上传到 GitHub

1. 打开 `wrangler.jsonc`，将里面的占位符替换成你刚才复制的 **Database ID**：
   ```jsonc
   "database_id": "粘贴你的_D1_DATABASE_ID"
   ```
2. 登录 [GitHub](https://github.com/)，点击右上角 **+** → **New repository**：
   - 仓库名例如：`everbiu-bg-booking`
   - 选 Public 或 Private 都可以（Cloudflare 都支持）
   - 点击 **Create repository**。
3. 将 `everbiu-bg-cloudflare/` 文件夹里的所有文件上传到该仓库（可用 Git 推送，或直接在 GitHub 网页点 **uploading an existing file** 拖入上传）：
   ```bash
   cd everbiu-bg-cloudflare
   git init
   git branch -M main
   git add .
   git commit -m "Initial Everbiu BG Cloudflare booking app"
   git remote add origin https://github.com/<你的用户名>/everbiu-bg-booking.git
   git push -u origin main
   ```

---

### 第三步：在 Cloudflare 连接 GitHub 自动部署

1. 回到 [Cloudflare Dashboard](https://dash.cloudflare.com/) → 左侧进入 **Compute (Workers)** → **Workers & Pages**。
2. 点击 **Create**（创建）→ 选择 **Import a repository**（从 GitHub 导入仓库）→ 授权并选择你刚才建的 `everbiu-bg-booking` 仓库。
3. 在构建设置页面：
   - **Project name**：`everbiu-bg-booking`
   - **Build command**：留空（不需要打包构建！）
   - **Deploy command**：保留默认的 `npx wrangler deploy`
   - **Root directory**：保持默认 `/`
4. 点击 **Save and Deploy**（保存并部署），等待约 30 秒即可完成！

---

### 第四步：验证上线并放到 WhatsApp 群组

1. 部署完成后，Cloudflare 会分配一个免费 HTTPS 网址，例如：
   `https://everbiu-bg-booking.<你的子域>.workers.dev`
2. 手机打开该网址：
   - 首次访问时，`src/worker.js` 会**自动在 D1 数据库建立数据表并写入默认示例局**，无需任何手动 SQL 操作。
   - 点进「**📍 场地与规则**」→「**✏️ 编辑资讯**」，把实际场地地址、收费和群规改好保存。
   - 删掉不需要的示例局，点「**＋ 开新局**」建好本周的真实开局日期。
3. 将这个网址贴到「**Everbiu BG 約戰交流區**」的**群组简介**或**置顶消息**中：
   - 群友点开链接输入一次昵称，之后每次点开即可一键报名、改到达时间、一键转场。
   - 报名完还可点「**📋 分享到 WhatsApp → 💬 转发到 WhatsApp**」，一键把最新整齐名单贴回群里。

---

## 后续更新与进阶玩法

- **自动更新**：以后只要修改 GitHub 仓库里的代码并 Push，Cloudflare 会自动重新部署。
- **自定义域名（可选）**：如果以后买了域名并托管在 Cloudflare，可在 Worker 的 **Settings → Domains & Routes** 绑定自己的短网址（例如 `bg.yourdomain.com`）。
- **本地开发测试**：
  ```bash
  npm install
  npm test        # 运行接口测试
  npm run dev     # 本地启动 Wrangler 预览
  ```
