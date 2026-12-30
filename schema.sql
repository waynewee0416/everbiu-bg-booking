-- Everbiu BG 預約看板、遊戲資料庫、群組電話人員資料庫與對局紀錄 D1 (SQLite) 資料表結構
-- 注意：src/worker.js 在收到 API 請求時會自動建表與升級，無需手動執行此檔案；
-- 如需手動初始化，可執行：npx wrangler d1 execute everbiu-bg-db --remote --file=./schema.sql

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,           -- 例如 2026-12-28
  date_key TEXT NOT NULL UNIQUE, -- 例如 28/12
  weekday TEXT NOT NULL,         -- 例如 星期一
  title TEXT NOT NULL,           -- 遊戲名 / 主題
  max_players INTEGER NOT NULL DEFAULT 4,
  host TEXT NOT NULL DEFAULT '群友',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS players (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id TEXT NOT NULL,
  name TEXT NOT NULL,
  member_phone TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  joined_at TEXT NOT NULL,
  FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_players_session_name
  ON players (session_id, lower(name));

-- 遊戲資料庫（支援手動管理及 BoardGameGeek 已擁有主遊戲同步）
CREATE TABLE IF NOT EXISTS games (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,                    -- 遊戲名稱
  min_players INTEGER NOT NULL DEFAULT 2,       -- 建議最少人數
  max_players INTEGER NOT NULL DEFAULT 4,       -- 建議最多人數
  scoring_rule TEXT NOT NULL DEFAULT 'highest', -- 'highest' (高分勝) 或 'lowest' (低分勝)
  category TEXT NOT NULL DEFAULT '',            -- 類型或備註
  bgg_id INTEGER UNIQUE,                        -- BoardGameGeek 遊戲唯一 ID（自動去重用）
  thumbnail TEXT NOT NULL DEFAULT '',           -- BGG 封面縮圖網址
  year_published INTEGER,                       -- 出版年份
  created_at TEXT NOT NULL
);

-- 參與人員資料庫（以 WhatsApp 群組電話號碼為唯一基準）
CREATE TABLE IF NOT EXISTS members (
  phone TEXT PRIMARY KEY,                     -- 正規化電話號碼（例如 85291234567）
  name TEXT NOT NULL,                         -- 群組顯示名稱 / 暱稱
  source TEXT NOT NULL DEFAULT 'whatsapp',    -- 'whatsapp' 或 'manual'
  in_group INTEGER NOT NULL DEFAULT 1,        -- 1 = 在 WhatsApp 群組內
  updated_at TEXT NOT NULL
);

-- 對局紀錄（必須對應 games 資料庫內的 game_id，並支援可選填的擴充／備註欄）
CREATE TABLE IF NOT EXISTS matches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  iso_date TEXT NOT NULL,                     -- 例如 2026-12-28
  date_key TEXT NOT NULL,                     -- 例如 28/12
  weekday TEXT NOT NULL,                      -- 例如 星期一
  game_id INTEGER NOT NULL,                   -- 對應 games(id)
  game_note TEXT NOT NULL DEFAULT '',         -- 可選填：遊玩擴充或其他對局備註
  recorded_by TEXT NOT NULL DEFAULT '群友',
  created_at TEXT NOT NULL,
  FOREIGN KEY (game_id) REFERENCES games(id)
);

-- 對局參與人員與分數（必須對應 members 資料庫內的 phone）
CREATE TABLE IF NOT EXISTS match_results (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  match_id INTEGER NOT NULL,
  member_phone TEXT NOT NULL,                 -- 對應 members(phone)
  score REAL NOT NULL,
  FOREIGN KEY (match_id) REFERENCES matches(id) ON DELETE CASCADE,
  FOREIGN KEY (member_phone) REFERENCES members(phone)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_match_results_unique_member
  ON match_results (match_id, member_phone);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
