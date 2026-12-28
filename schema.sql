-- Everbiu BG 预约看板 D1 (SQLite) 数据表结构
-- 注意：src/worker.js 在首次收到 API 请求时会自动建表，无需手动执行此文件；
-- 如需手动初始化或查看表结构，可执行：npx wrangler d1 execute everbiu-bg-db --remote --file=./schema.sql

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,           -- 例如 2026-12-28
  date_key TEXT NOT NULL UNIQUE, -- 例如 28/12
  weekday TEXT NOT NULL,         -- 例如 星期一
  title TEXT NOT NULL,           -- 游戏名 / 主题
  max_players INTEGER NOT NULL DEFAULT 4,
  host TEXT NOT NULL DEFAULT '群友',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS players (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id TEXT NOT NULL,
  name TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  joined_at TEXT NOT NULL,
  FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_players_session_name
  ON players (session_id, lower(name));

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
