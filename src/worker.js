const WEEKDAYS_ZH = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];

const DEFAULT_GROUP_NAME = 'Everbiu BG 約戰交流區';
const DEFAULT_BGG_USERNAME = 'hkwayne1984';

const DEFAULT_VENUE_INFO = {
  location: '旺角／油麻地 Party Room（點上方「場地與規則」即可隨時更新實際地址）',
  fee: '約 HK$70 / 位（平日晚間；實際按當日開局人數平分）',
  hours: '平日 19:00–23:30｜週末及公眾假期 14:00–23:00',
  rules: [
    '一般預設 4 人成團，開局時可自訂人數上限（例如 6 人 / 8 人）',
    '報名時可附上預計到達時間（如 19:00）或想玩的桌遊名稱',
    '完局後請於網頁版「對局紀錄」選擇遊戲庫遊戲與群組成員記錄分數',
  ],
};

const DEFAULT_GAMES = [
  { id: 1, name: '卡坦島 Catan', minPlayers: 3, maxPlayers: 4, scoringRule: 'highest', category: '策略交易' },
  { id: 2, name: '璀璨寶石 Splendor', minPlayers: 2, maxPlayers: 4, scoringRule: 'highest', category: '引擎構築' },
  { id: 3, name: '殖民火星 Terraforming Mars', minPlayers: 1, maxPlayers: 5, scoringRule: 'highest', category: '重策經營' },
  { id: 4, name: '翼展 Wingspan', minPlayers: 1, maxPlayers: 5, scoringRule: 'highest', category: '卡牌引擎' },
  { id: 5, name: '血染鐘樓 Blood on the Clocktower', minPlayers: 5, maxPlayers: 15, scoringRule: 'highest', category: '陣營推理' },
  { id: 6, name: '牛頭王 6 nimmt!', minPlayers: 2, maxPlayers: 10, scoringRule: 'lowest', category: '輕鬆派對' },
];

const DEFAULT_MEMBERS = [
  { phone: '85291234501', name: 'Wayne', source: 'whatsapp', inGroup: 1 },
  { phone: '85291234502', name: 'Allan Koh', source: 'whatsapp', inGroup: 1 },
  { phone: '85291234503', name: 'KY', source: 'whatsapp', inGroup: 1 },
  { phone: '85291234504', name: 'kc', source: 'whatsapp', inGroup: 1 },
  { phone: '85291234505', name: 'Janette@bg', source: 'whatsapp', inGroup: 1 },
  { phone: '85291234506', name: 'Lara@botc', source: 'whatsapp', inGroup: 1 },
];

/**
 * 正規化 WhatsApp 群組電話號碼（以純數字國碼+號碼為唯一基準，例如 "85291234567"）
 * - 支援傳入 WhatsApp JID（如 "85291234567:12@s.whatsapp.net"）
 * - 若輸入 8 位香港本地手機號碼（如 "9123 4567"），自動補上香港國碼 "852"
 */
export function normalizePhone(raw) {
  if (!raw || typeof raw !== 'string') return null;
  let cleaned = raw.trim();
  if (cleaned.includes('@')) {
    if (cleaned.endsWith('@lid')) return null;
    cleaned = cleaned.split('@')[0];
  }
  if (cleaned.includes(':')) {
    cleaned = cleaned.split(':')[0];
  }
  const digits = cleaned.replace(/\D/g, '');
  if (!digits) return null;

  if (digits.length === 8 && /^[456789]/.test(digits)) {
    return `852${digits}`;
  }
  if (digits.length < 8 || digits.length > 15) {
    return null;
  }
  return digits;
}

export function formatPhoneDisplay(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('852') && digits.length === 11) {
    return `+852 ${digits.slice(3, 7)} ${digits.slice(7)}`;
  }
  if (digits.startsWith('853') && digits.length === 11) {
    return `+853 ${digits.slice(3, 7)} ${digits.slice(7)}`;
  }
  if (digits.startsWith('886') && digits.length === 12) {
    return `+886 ${digits.slice(3, 6)} ${digits.slice(6, 9)} ${digits.slice(9)}`;
  }
  return `+${digits}`;
}

/**
 * 將日期（支援 "28/12"、"3/1"、"2026-12-28"）標準化為 { dateKey, isoDate, weekday }
 */
export function normalizeDateInput(raw, referenceDate = new Date()) {
  if (!raw || typeof raw !== 'string') return null;
  const cleaned = raw.trim().replace(/[（）()]/g, '');

  let day;
  let month;
  let year = referenceDate.getFullYear();

  const ymd = cleaned.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})$/);
  const dm = cleaned.match(/^(\d{1,2})[\/\-](\d{1,2})$/);

  if (ymd) {
    year = Number(ymd[1]);
    month = Number(ymd[2]);
    day = Number(ymd[3]);
  } else if (dm) {
    day = Number(dm[1]);
    month = Number(dm[2]);
    const refMonth = referenceDate.getMonth() + 1;
    if (refMonth >= 11 && month <= 2) {
      year += 1;
    } else if (refMonth <= 2 && month >= 11) {
      year -= 1;
    }
  } else {
    return null;
  }

  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const d = new Date(year, month - 1, day);
  if (d.getFullYear() !== year || d.getMonth() !== month - 1 || d.getDate() !== day) {
    return null;
  }

  return {
    dateKey: `${day}/${month}`,
    isoDate: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
    weekday: WEEKDAYS_ZH[d.getDay()],
  };
}

export function rankMatchResults(rawResults, scoringRule = 'highest') {
  if (!Array.isArray(rawResults)) return [];
  const lowestWins = scoringRule === 'lowest';
  const sorted = [...rawResults].sort((a, b) =>
    lowestWins ? a.score - b.score : b.score - a.score
  );
  const bestScore = sorted.length > 0 ? sorted[0].score : null;
  return sorted.map((r) => ({
    ...r,
    isWinner: bestScore !== null && r.score === bestScore,
  }));
}

export function formatScoreValue(score) {
  return Number.isInteger(score) ? String(score) : String(Number(score.toFixed(2)));
}

export function formatMatchBlock(match) {
  const results = match.results || [];
  const medals = ['🥇', '🥈', '🥉'];
  const ruleHint = match.scoringRule === 'lowest' ? '（低分勝）' : '';
  const lines = [
    `🏆 *#${match.id}｜${match.dateKey} (${match.weekday}) — ${match.gameName}${ruleHint}*`,
  ];
  if (match.gameNote) {
    lines.push(`🧩 擴充／備註：${match.gameNote}`);
  }
  results.forEach((r, idx) => {
    const prefix = medals[idx] || `${idx + 1}.`;
    const crown = r.isWinner ? ' 👑' : '';
    lines.push(`${prefix} ${r.name}：*${formatScoreValue(r.score)}* 分${crown}`);
  });
  return lines.join('\n');
}

export function formatSessionBlock(session) {
  const count = session.players.length;
  const remaining = Math.max(0, session.maxPlayers - count);
  const statusTag =
    remaining === 0
      ? `✅ 已成團 ${count}/${session.maxPlayers}`
      : `🪑 ${count}/${session.maxPlayers}（缺 ${remaining} 人）`;
  const titlePart =
    session.title && session.title !== '自由約開 Game' ? `｜${session.title}` : '';

  const lines = [`📅 *${session.dateKey} (${session.weekday})*${titlePart} [${statusTag}]`];
  for (let i = 0; i < session.maxPlayers; i++) {
    const p = session.players[i];
    if (p) {
      lines.push(`${i + 1}. ${p.name}${p.note ? ` (${p.note})` : ''}`);
    } else {
      lines.push(`${i + 1}. `);
    }
  }
  return lines.join('\n');
}

export function formatAllSessions(state, siteUrl = '') {
  if (!state.sessions.length) {
    const linkLine = siteUrl ? `\n🌐 預約與記局網頁：${siteUrl}` : '';
    return `🎲 *${state.groupName} — 約開 Game 名單*\n\n目前暫無開局日期，打開預約網頁即可發起第一局！${linkLine}`;
  }
  const body = state.sessions.map(formatSessionBlock).join('\n\n');
  const linkLine = siteUrl ? `\n\n🌐 線上預約 / 記錄對局戰績：\n${siteUrl}` : '';
  return `🎲 *${state.groupName} — 約開 Game 名單*\n\n${body}${linkLine}`;
}

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'access-control-allow-origin': '*',
      'access-control-allow-methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'access-control-allow-headers': 'Content-Type, X-Source, X-Webhook-Secret, Authorization',
    },
  });
}

function maybeNotifyRailwayBot({ request, env, ctx, text }) {
  const webhookUrl = (env.BOT_WEBHOOK_URL || '').trim();
  if (!webhookUrl || !text) return;
  if (request.headers.get('x-source') === 'whatsapp-bot') return;

  const headers = { 'Content-Type': 'application/json' };
  const secret = (env.BOT_WEBHOOK_SECRET || '').trim();
  if (secret) headers['X-Webhook-Secret'] = secret;

  const task = fetch(webhookUrl, {
    method: 'POST',
    headers,
    body: JSON.stringify({ text }),
  }).catch(() => {});

  if (ctx && typeof ctx.waitUntil === 'function') {
    ctx.waitUntil(task);
  }
}

function decodeXmlEntities(str) {
  return String(str || '')
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

/**
 * 解析 BoardGameGeek XML API2 collection 回傳內容
 * 僅保留「已擁有（own="1"）」的主遊戲（排除 boardgameexpansion）
 */
export function parseBggCollectionXml(xmlText) {
  if (!xmlText || typeof xmlText !== 'string') return [];
  const items = [];
  const seenIds = new Set();
  const itemRegex = /<item\b([^>]*)>([\s\S]*?)<\/item>/gi;

  let match;
  while ((match = itemRegex.exec(xmlText)) !== null) {
    const attrs = match[1] || '';
    const body = match[2] || '';

    const subtypeMatch = attrs.match(/\bsubtype="([^"]+)"/i);
    const subtype = subtypeMatch ? subtypeMatch[1].toLowerCase() : 'boardgame';
    if (subtype === 'boardgameexpansion') continue;

    const statusMatch = body.match(/<status\b([^>]*)\/?>/i);
    if (statusMatch) {
      const ownMatch = statusMatch[1].match(/\bown="([^"]+)"/i);
      if (ownMatch && ownMatch[1] !== '1') continue;
    }

    const idMatch = attrs.match(/\bobjectid="(\d+)"/i);
    const bggId = idMatch ? Number(idMatch[1]) : null;
    if (bggId && seenIds.has(bggId)) continue;

    const nameMatch = body.match(/<name\b[^>]*>([\s\S]*?)<\/name>/i);
    const name = decodeXmlEntities(nameMatch ? nameMatch[1] : '').trim();
    if (!name) continue;

    const yearMatch = body.match(/<yearpublished>(\d{4})<\/yearpublished>/i);
    const yearPublished = yearMatch ? Number(yearMatch[1]) : null;

    const thumbMatch = body.match(/<thumbnail>([\s\S]*?)<\/thumbnail>/i);
    const thumbnail = decodeXmlEntities(thumbMatch ? thumbMatch[1] : '').trim();

    const statsMatch = body.match(/<stats\b([^>]*)>/i);
    let minPlayers = 2;
    let maxPlayers = 4;
    if (statsMatch) {
      const minM = statsMatch[1].match(/\bminplayers="(\d+)"/i);
      const maxM = statsMatch[1].match(/\bmaxplayers="(\d+)"/i);
      if (minM && Number(minM[1]) > 0) minPlayers = Math.min(30, Number(minM[1]));
      if (maxM && Number(maxM[1]) > 0) maxPlayers = Math.min(30, Number(maxM[1]));
      if (maxPlayers < minPlayers) maxPlayers = minPlayers;
    }

    if (bggId) seenIds.add(bggId);
    items.push({
      bggId,
      name,
      minPlayers,
      maxPlayers,
      thumbnail,
      yearPublished,
    });
  }

  return items;
}

function parseCsvRows(csvText) {
  const rows = [];
  let row = [];
  let cell = '';
  let inQuotes = false;
  const text = String(csvText || '').replace(/^\uFEFF/, '');

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') i += 1;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else if (ch === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

/**
 * 解析從 BGG 收藏頁匯出的 collection.csv
 * 僅匯入「已擁有（own = 1）」的主遊戲（排除 expansion / boardgameexpansion）
 */
export function parseBggCollectionCsv(csvText) {
  const rows = parseCsvRows(csvText).filter((r) => r.some((c) => String(c).trim() !== ''));
  if (rows.length < 2) return [];

  const headerMap = new Map();
  rows[0].forEach((h, idx) => {
    headerMap.set(String(h || '').trim().toLowerCase(), idx);
  });

  const col = (r, ...names) => {
    for (const n of names) {
      const idx = headerMap.get(n);
      if (idx !== undefined && r[idx] !== undefined) {
        return String(r[idx]).trim();
      }
    }
    return '';
  };

  const hasOwnCol = headerMap.has('own');
  const items = [];
  const seenKeys = new Set();

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    if (hasOwnCol) {
      const ownVal = col(r, 'own').toLowerCase();
      if (ownVal !== '1' && ownVal !== 'true' && ownVal !== 'yes') continue;
    }

    const itemType = col(r, 'itemtype', 'subtype', 'objecttype').toLowerCase();
    if (itemType.includes('expansion')) continue;

    const name = col(r, 'objectname', 'name', 'title');
    if (!name) continue;

    const rawId = col(r, 'objectid', 'bgg_id', 'id');
    const bggId = /^\d+$/.test(rawId) ? Number(rawId) : null;
    const dedupKey = bggId ? `id:${bggId}` : `name:${name.toLowerCase()}`;
    if (seenKeys.has(dedupKey)) continue;
    seenKeys.add(dedupKey);

    const minRaw = Number(col(r, 'minplayers'));
    const maxRaw = Number(col(r, 'maxplayers'));
    const minPlayers = Number.isFinite(minRaw) && minRaw >= 1 ? Math.min(30, minRaw) : 2;
    const maxPlayers =
      Number.isFinite(maxRaw) && maxRaw >= minPlayers ? Math.min(30, maxRaw) : Math.max(4, minPlayers);

    const yearRaw = col(r, 'yearpublished', 'year');
    const yearPublished = /^\d{4}$/.test(yearRaw) ? Number(yearRaw) : null;

    items.push({
      bggId,
      name,
      minPlayers,
      maxPlayers,
      thumbnail: col(r, 'thumbnail', 'image'),
      yearPublished,
    });
  }

  return items;
}

async function upsertBggGamesIntoDb(db, items, { username = DEFAULT_BGG_USERNAME, method = 'api' } = {}) {
  const existingRes = await db.prepare('SELECT id, name, bgg_id, scoring_rule, category FROM games').all();
  const byBggId = new Map();
  const byNameLower = new Map();

  for (const row of existingRes.results || []) {
    if (row.bgg_id) byBggId.set(Number(row.bgg_id), row);
    byNameLower.set(String(row.name || '').toLowerCase(), row);
  }

  const now = new Date().toISOString();
  const stmts = [];
  let addedCount = 0;
  let updatedCount = 0;

  for (const item of items) {
    const existing =
      (item.bggId && byBggId.get(item.bggId)) ||
      byNameLower.get(item.name.toLowerCase()) ||
      null;

    if (existing) {
      updatedCount += 1;
      stmts.push(
        db
          .prepare(
            `UPDATE games
             SET bgg_id = COALESCE(?, bgg_id),
                 min_players = ?,
                 max_players = ?,
                 thumbnail = CASE WHEN ? != '' THEN ? ELSE thumbnail END,
                 year_published = COALESCE(?, year_published)
             WHERE id = ?`
          )
          .bind(
            item.bggId || null,
            item.minPlayers,
            item.maxPlayers,
            item.thumbnail || '',
            item.thumbnail || '',
            item.yearPublished || null,
            existing.id
          )
      );
    } else {
      addedCount += 1;
      stmts.push(
        db
          .prepare(
            `INSERT OR IGNORE INTO games
             (name, min_players, max_players, scoring_rule, category, bgg_id, thumbnail, year_published, created_at)
             VALUES (?, ?, ?, 'highest', 'BGG 收藏', ?, ?, ?, ?)`
          )
          .bind(
            item.name,
            item.minPlayers,
            item.maxPlayers,
            item.bggId || null,
            item.thumbnail || '',
            item.yearPublished || null,
            now
          )
      );
    }
  }

  const meta = {
    username: String(username || DEFAULT_BGG_USERNAME).trim() || DEFAULT_BGG_USERNAME,
    lastSyncedAt: now,
    totalFetched: items.length,
    addedCount,
    updatedCount,
    lastMethod: method,
  };

  stmts.push(
    db
      .prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)')
      .bind('bgg_sync_meta', JSON.stringify(meta))
  );

  // 分批寫入避免單次 D1 batch 語句過多
  const CHUNK_SIZE = 60;
  for (let i = 0; i < stmts.length; i += CHUNK_SIZE) {
    await db.batch(stmts.slice(i, i + CHUNK_SIZE));
  }

  return meta;
}

export async function syncBggCollectionToDb(
  db,
  {
    username = DEFAULT_BGG_USERNAME,
    token = '',
    fetchImpl = globalThis.fetch,
    retryDelayMs = 2500,
    maxRetries = 4,
  } = {}
) {
  const cleanUser = String(username || DEFAULT_BGG_USERNAME).trim();
  const cleanToken = String(token || '').trim();
  if (!cleanUser) {
    return { ok: false, status: 400, error: '請提供有效的 BoardGameGeek 帳號名稱。' };
  }
  if (!cleanToken) {
    return {
      ok: false,
      status: 400,
      error:
        '尚未設定 BGG_API_TOKEN。自 2025 年 7 月起 BGG 官方 API 須使用免費 Bearer Token（請於 boardgamegeek.com/applications 申請後貼至 Cloudflare Secrets，或先使用「匯入 BGG CSV」立即匯入收藏）。',
    };
  }

  // 只抓取「已擁有（own=1）」且排除擴充（excludesubtype=boardgameexpansion）的主遊戲
  const apiUrl =
    `https://boardgamegeek.com/xmlapi2/collection` +
    `?username=${encodeURIComponent(cleanUser)}&own=1&stats=1&excludesubtype=boardgameexpansion`;

  let xmlText = '';
  let lastStatus = 0;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const res = await fetchImpl(apiUrl, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${cleanToken}`,
        Accept: 'application/xml, text/xml',
      },
    });
    lastStatus = res.status;

    if (res.status === 200) {
      xmlText = await res.text();
      break;
    }

    if (res.status === 202 && attempt < maxRetries) {
      if (retryDelayMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
      }
      continue;
    }

    if (res.status === 401 || res.status === 403) {
      return {
        ok: false,
        status: 401,
        error: 'BGG API Token 驗證失敗（HTTP 401/403），請確認 Cloudflare 的 BGG_API_TOKEN 設定正確且已獲 BGG 批核。',
      };
    }

    return {
      ok: false,
      status: 502,
      error: `BGG 伺服器暫時無法回應（HTTP ${res.status}），請稍後再試或改用 BGG CSV 匯入。`,
    };
  }

  if (!xmlText) {
    return {
      ok: false,
      status: 202,
      error: 'BGG 正在排隊整理你的收藏清單（HTTP 202），請等候約 5–10 秒後再點擊一次「同步 BGG」。',
    };
  }

  const parsed = parseBggCollectionXml(xmlText);
  const meta = await upsertBggGamesIntoDb(db, parsed, { username: cleanUser, method: 'api' });
  return { ok: true, status: 200, meta, parsedCount: parsed.length };
}

let schemaReady = false;

async function ensureSchema(db) {
  if (schemaReady) return;

  // 若舊版資料庫存在未包含 game_id 的舊 matches 表，先升級重建
  try {
    const matchCols = await db.prepare('PRAGMA table_info(matches)').all();
    const cols = (matchCols.results || []).map((c) => c.name);
    if (cols.length > 0 && !cols.includes('game_id')) {
      await db.batch([
        db.prepare('DROP TABLE IF EXISTS match_results'),
        db.prepare('DROP TABLE IF EXISTS matches'),
      ]);
    } else if (cols.length > 0 && !cols.includes('game_note')) {
      await db.prepare("ALTER TABLE matches ADD COLUMN game_note TEXT NOT NULL DEFAULT ''").run();
    }
  } catch {
    // 忽略首次建表前的查詢
  }

  // 自動升級舊版 games 表（補上 BGG 欄位）
  try {
    const gameCols = await db.prepare('PRAGMA table_info(games)').all();
    const gCols = (gameCols.results || []).map((c) => c.name);
    if (gCols.length > 0) {
      if (!gCols.includes('bgg_id')) {
        await db.prepare('ALTER TABLE games ADD COLUMN bgg_id INTEGER').run();
      }
      if (!gCols.includes('thumbnail')) {
        await db.prepare("ALTER TABLE games ADD COLUMN thumbnail TEXT NOT NULL DEFAULT ''").run();
      }
      if (!gCols.includes('year_published')) {
        await db.prepare('ALTER TABLE games ADD COLUMN year_published INTEGER').run();
      }
    }
  } catch {
    // ignore
  }

  try {
    const playerCols = await db.prepare('PRAGMA table_info(players)').all();
    const pCols = (playerCols.results || []).map((c) => c.name);
    if (pCols.length > 0 && !pCols.includes('member_phone')) {
      await db.prepare("ALTER TABLE players ADD COLUMN member_phone TEXT NOT NULL DEFAULT ''").run();
    }
  } catch {
    // ignore
  }

  await db.batch([
    db.prepare(`
      CREATE TABLE IF NOT EXISTS sessions (
        id TEXT PRIMARY KEY,
        date_key TEXT NOT NULL UNIQUE,
        weekday TEXT NOT NULL,
        title TEXT NOT NULL,
        max_players INTEGER NOT NULL DEFAULT 4,
        host TEXT NOT NULL DEFAULT '群友',
        created_at TEXT NOT NULL
      )
    `),
    db.prepare(`
      CREATE TABLE IF NOT EXISTS players (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        session_id TEXT NOT NULL,
        name TEXT NOT NULL,
        member_phone TEXT NOT NULL DEFAULT '',
        note TEXT NOT NULL DEFAULT '',
        joined_at TEXT NOT NULL,
        FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE
      )
    `),
    db.prepare(`
      CREATE UNIQUE INDEX IF NOT EXISTS idx_players_session_name
        ON players (session_id, lower(name))
    `),
    db.prepare(`
      CREATE TABLE IF NOT EXISTS games (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL UNIQUE,
        min_players INTEGER NOT NULL DEFAULT 2,
        max_players INTEGER NOT NULL DEFAULT 4,
        scoring_rule TEXT NOT NULL DEFAULT 'highest',
        category TEXT NOT NULL DEFAULT '',
        bgg_id INTEGER UNIQUE,
        thumbnail TEXT NOT NULL DEFAULT '',
        year_published INTEGER,
        created_at TEXT NOT NULL
      )
    `),
    db.prepare(`
      CREATE UNIQUE INDEX IF NOT EXISTS idx_games_bgg_id
        ON games (bgg_id) WHERE bgg_id IS NOT NULL
    `),
    db.prepare(`
      CREATE TABLE IF NOT EXISTS members (
        phone TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        source TEXT NOT NULL DEFAULT 'whatsapp',
        in_group INTEGER NOT NULL DEFAULT 1,
        updated_at TEXT NOT NULL
      )
    `),
    db.prepare(`
      CREATE TABLE IF NOT EXISTS matches (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        iso_date TEXT NOT NULL,
        date_key TEXT NOT NULL,
        weekday TEXT NOT NULL,
        game_id INTEGER NOT NULL,
        game_note TEXT NOT NULL DEFAULT '',
        recorded_by TEXT NOT NULL DEFAULT '群友',
        created_at TEXT NOT NULL,
        FOREIGN KEY (game_id) REFERENCES games(id)
      )
    `),
    db.prepare(`
      CREATE TABLE IF NOT EXISTS match_results (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        match_id INTEGER NOT NULL,
        member_phone TEXT NOT NULL,
        score REAL NOT NULL,
        FOREIGN KEY (match_id) REFERENCES matches(id) ON DELETE CASCADE,
        FOREIGN KEY (member_phone) REFERENCES members(phone)
      )
    `),
    db.prepare(`
      CREATE UNIQUE INDEX IF NOT EXISTS idx_match_results_unique_member
        ON match_results (match_id, member_phone)
    `),
    db.prepare(`
      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      )
    `),
  ]);

  const now = new Date().toISOString();

  // 確保遊戲庫若為空時寫入預設常用桌遊
  const gamesCountRow = await db.prepare('SELECT COUNT(*) AS cnt FROM games').first();
  if (!Number(gamesCountRow?.cnt)) {
    await db.batch(
      DEFAULT_GAMES.map((g) =>
        db
          .prepare(
            'INSERT OR IGNORE INTO games (id, name, min_players, max_players, scoring_rule, category, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
          )
          .bind(g.id, g.name, g.minPlayers, g.maxPlayers, g.scoringRule, g.category, now)
      )
    );
  }

  // 確保人員庫若為空時寫入預設群組成員範本
  const membersCountRow = await db.prepare('SELECT COUNT(*) AS cnt FROM members').first();
  if (!Number(membersCountRow?.cnt)) {
    await db.batch(
      DEFAULT_MEMBERS.map((m) =>
        db
          .prepare(
            'INSERT OR IGNORE INTO members (phone, name, source, in_group, updated_at) VALUES (?, ?, ?, ?, ?)'
          )
          .bind(m.phone, m.name, m.source, m.inGroup, now)
      )
    );
  }

  const initFlag = await db
    .prepare('SELECT value FROM settings WHERE key = ?')
    .bind('initialized')
    .first();

  if (!initFlag) {
    await db.batch([
      db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').bind(
        'group_name',
        DEFAULT_GROUP_NAME
      ),
      db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').bind(
        'venue_info',
        JSON.stringify(DEFAULT_VENUE_INFO)
      ),
      db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').bind(
        'initialized',
        '1'
      ),
      db
        .prepare(
          'INSERT OR IGNORE INTO sessions (id, date_key, weekday, title, max_players, host, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
        )
        .bind('2026-12-28', '28/12', '星期一', '平日收工 Board Game 局', 4, 'Wayne', now),
      db
        .prepare(
          'INSERT OR IGNORE INTO sessions (id, date_key, weekday, title, max_players, host, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
        )
        .bind('2026-12-29', '29/12', '星期二', '輕鬆策略局', 4, 'Wayne', now),
      db
        .prepare(
          'INSERT OR IGNORE INTO sessions (id, date_key, weekday, title, max_players, host, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
        )
        .bind('2026-12-30', '30/12', '星期三', '中策 / 派對遊戲局', 4, 'Wayne', now),
      db
        .prepare(
          'INSERT OR IGNORE INTO sessions (id, date_key, weekday, title, max_players, host, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
        )
        .bind('2027-01-03', '3/1', '星期日', '週末全日桌遊局', 4, 'Wayne', now),
      db
        .prepare(
          'INSERT OR IGNORE INTO players (session_id, name, member_phone, note, joined_at) VALUES (?, ?, ?, ?, ?)'
        )
        .bind('2026-12-28', 'Wayne', '85291234501', '', now),
      db
        .prepare(
          'INSERT OR IGNORE INTO players (session_id, name, member_phone, note, joined_at) VALUES (?, ?, ?, ?, ?)'
        )
        .bind('2026-12-28', 'Allan Koh', '85291234502', '', now),
      db
        .prepare(
          'INSERT OR IGNORE INTO players (session_id, name, member_phone, note, joined_at) VALUES (?, ?, ?, ?, ?)'
        )
        .bind('2026-12-28', 'KY', '85291234503', '19:00', now),
      db
        .prepare(
          'INSERT OR IGNORE INTO players (session_id, name, member_phone, note, joined_at) VALUES (?, ?, ?, ?, ?)'
        )
        .bind('2026-12-28', 'kc', '85291234504', '', now),
      db
        .prepare(
          'INSERT OR IGNORE INTO players (session_id, name, member_phone, note, joined_at) VALUES (?, ?, ?, ?, ?)'
        )
        .bind('2026-12-29', 'Wayne', '85291234501', '', now),
      db
        .prepare(
          'INSERT OR IGNORE INTO players (session_id, name, member_phone, note, joined_at) VALUES (?, ?, ?, ?, ?)'
        )
        .bind('2026-12-30', 'Wayne', '85291234501', '', now),
      db
        .prepare(
          'INSERT OR IGNORE INTO players (session_id, name, member_phone, note, joined_at) VALUES (?, ?, ?, ?, ?)'
        )
        .bind('2026-12-30', 'Allan Koh', '85291234502', '', now),
      db
        .prepare(
          'INSERT OR IGNORE INTO players (session_id, name, member_phone, note, joined_at) VALUES (?, ?, ?, ?, ?)'
        )
        .bind('2027-01-03', 'Wayne', '85291234501', '', now),
      // 預置示範對局紀錄（對應 game_id = 1 卡坦島 及 4 位群組成員電話）
      db
        .prepare(
          'INSERT INTO matches (id, iso_date, date_key, weekday, game_id, game_note, recorded_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
        )
        .bind(1, '2026-12-28', '28/12', '星期一', 1, '基礎版（含最長道路計分）', 'Wayne', now),
      db
        .prepare('INSERT INTO match_results (match_id, member_phone, score) VALUES (?, ?, ?)')
        .bind(1, '85291234501', 10),
      db
        .prepare('INSERT INTO match_results (match_id, member_phone, score) VALUES (?, ?, ?)')
        .bind(1, '85291234503', 9),
      db
        .prepare('INSERT INTO match_results (match_id, member_phone, score) VALUES (?, ?, ?)')
        .bind(1, '85291234502', 8),
      db
        .prepare('INSERT INTO match_results (match_id, member_phone, score) VALUES (?, ?, ?)')
        .bind(1, '85291234504', 7),
    ]);
  }

  schemaReady = true;
}

async function readFullState(db, env = {}) {
  const [
    settingsRes,
    sessionsRes,
    playersRes,
    gamesRes,
    membersRes,
    matchesRes,
    matchResultsRes,
  ] = await db.batch([
    db.prepare('SELECT key, value FROM settings'),
    db.prepare(
      'SELECT id, date_key, weekday, title, max_players, host, created_at FROM sessions ORDER BY id ASC'
    ),
    db.prepare(
      'SELECT id, session_id, name, member_phone, note, joined_at FROM players ORDER BY id ASC'
    ),
    db.prepare(
      'SELECT id, name, min_players, max_players, scoring_rule, category, bgg_id, thumbnail, year_published, created_at FROM games ORDER BY name COLLATE NOCASE ASC'
    ),
    db.prepare(
      'SELECT phone, name, source, in_group, updated_at FROM members ORDER BY in_group DESC, name ASC'
    ),
    db.prepare(
      'SELECT id, iso_date, date_key, weekday, game_id, game_note, recorded_by, created_at FROM matches ORDER BY iso_date DESC, id DESC LIMIT 100'
    ),
    db.prepare('SELECT id, match_id, member_phone, score FROM match_results ORDER BY id ASC'),
  ]);

  const settingsMap = Object.fromEntries(
    (settingsRes.results || []).map((row) => [row.key, row.value])
  );

  let venueInfo = DEFAULT_VENUE_INFO;
  if (settingsMap.venue_info) {
    try {
      venueInfo = JSON.parse(settingsMap.venue_info);
    } catch {
      venueInfo = DEFAULT_VENUE_INFO;
    }
  }

  let bggSync = {
    username: (env?.BGG_USERNAME || DEFAULT_BGG_USERNAME).trim(),
    lastSyncedAt: null,
    totalFetched: 0,
    addedCount: 0,
    updatedCount: 0,
    lastMethod: null,
    hasTokenConfigured: Boolean((env?.BGG_API_TOKEN || '').trim()),
  };
  if (settingsMap.bgg_sync_meta) {
    try {
      bggSync = {
        ...bggSync,
        ...JSON.parse(settingsMap.bgg_sync_meta),
        hasTokenConfigured: Boolean((env?.BGG_API_TOKEN || '').trim()),
      };
    } catch {
      // ignore invalid json
    }
  }

  const members = (membersRes.results || []).map((m) => ({
    phone: m.phone,
    phoneDisplay: formatPhoneDisplay(m.phone),
    name: m.name,
    source: m.source || 'whatsapp',
    inGroup: Boolean(m.in_group),
    updatedAt: m.updated_at,
  }));
  const memberByPhone = new Map(members.map((m) => [m.phone, m]));
  const memberByNameLower = new Map(members.map((m) => [m.name.toLowerCase(), m]));

  const games = (gamesRes.results || []).map((g) => ({
    id: Number(g.id),
    name: g.name,
    minPlayers: Number(g.min_players),
    maxPlayers: Number(g.max_players),
    scoringRule: g.scoring_rule === 'lowest' ? 'lowest' : 'highest',
    category: g.category || '',
    bggId: g.bgg_id ? Number(g.bgg_id) : null,
    thumbnail: g.thumbnail || '',
    yearPublished: g.year_published ? Number(g.year_published) : null,
    createdAt: g.created_at,
  }));
  const gameById = new Map(games.map((g) => [g.id, g]));

  const playersBySession = new Map();
  for (const row of playersRes.results || []) {
    if (!playersBySession.has(row.session_id)) {
      playersBySession.set(row.session_id, []);
    }
    const matchedMember =
      (row.member_phone && memberByPhone.get(row.member_phone)) ||
      memberByNameLower.get(String(row.name || '').toLowerCase()) ||
      null;
    playersBySession.get(row.session_id).push({
      name: matchedMember ? matchedMember.name : row.name,
      memberPhone: matchedMember ? matchedMember.phone : row.member_phone || '',
      note: row.note || '',
      joinedAt: row.joined_at,
    });
  }

  const sessions = (sessionsRes.results || []).map((s) => ({
    id: s.id,
    dateKey: s.date_key,
    isoDate: s.id,
    weekday: s.weekday,
    title: s.title,
    maxPlayers: Number(s.max_players),
    host: s.host,
    players: playersBySession.get(s.id) || [],
  }));

  const rawResultsByMatch = new Map();
  for (const row of matchResultsRes.results || []) {
    const mId = Number(row.match_id);
    if (!rawResultsByMatch.has(mId)) {
      rawResultsByMatch.set(mId, []);
    }
    const member = memberByPhone.get(row.member_phone);
    rawResultsByMatch.get(mId).push({
      memberPhone: row.member_phone,
      phoneDisplay: formatPhoneDisplay(row.member_phone),
      name: member ? member.name : formatPhoneDisplay(row.member_phone),
      score: Number(row.score),
    });
  }

  const matches = (matchesRes.results || []).map((m) => {
    const mId = Number(m.id);
    const gameId = Number(m.game_id);
    const gameObj = gameById.get(gameId);
    const scoringRule = gameObj?.scoringRule || 'highest';
    const results = rankMatchResults(rawResultsByMatch.get(mId) || [], scoringRule);
    return {
      id: mId,
      isoDate: m.iso_date,
      dateKey: m.date_key,
      weekday: m.weekday,
      gameId,
      gameName: gameObj ? gameObj.name : `遊戲 #${gameId}`,
      gameNote: m.game_note || '',
      scoringRule,
      recordedBy: m.recorded_by,
      createdAt: m.created_at,
      results,
    };
  });

  return {
    groupName: settingsMap.group_name || DEFAULT_GROUP_NAME,
    venueInfo,
    bggSync,
    games,
    members,
    sessions,
    matches,
  };
}

async function findSessionRow(db, rawDate) {
  const normalized = normalizeDateInput(rawDate);
  if (!normalized) return null;
  return await db
    .prepare(
      'SELECT id, date_key, weekday, title, max_players, host FROM sessions WHERE id = ? OR date_key = ?'
    )
    .bind(normalized.isoDate, normalized.dateKey)
    .first();
}

async function upsertMemberIfPhoneProvided(db, rawPhone, rawName, source = 'whatsapp') {
  const phone = normalizePhone(rawPhone);
  if (!phone) return '';
  const cleanName = String(rawName || '').trim() || `群友 ${phone.slice(-4)}`;
  const now = new Date().toISOString();
  const existing = await db
    .prepare('SELECT phone, name FROM members WHERE phone = ?')
    .bind(phone)
    .first();

  if (!existing) {
    await db
      .prepare(
        'INSERT INTO members (phone, name, source, in_group, updated_at) VALUES (?, ?, ?, 1, ?)'
      )
      .bind(phone, cleanName, source, now)
      .run();
  } else if (
    cleanName &&
    !/^群友\s*\d+$/.test(cleanName) &&
    (/^群友\s*\d+$/.test(existing.name) || existing.name === existing.phone)
  ) {
    await db
      .prepare('UPDATE members SET name = ?, updated_at = ? WHERE phone = ?')
      .bind(cleanName, now, phone)
      .run();
  }
  return phone;
}

async function readJsonBody(request) {
  try {
    return await request.json();
  } catch {
    return {};
  }
}

export function resetSchemaCacheForTests() {
  schemaReady = false;
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (url.pathname.startsWith('/api/')) {
      if (request.method === 'OPTIONS') {
        return jsonResponse({ ok: true });
      }

      if (url.pathname === '/api/health') {
        return jsonResponse({ ok: true, dbBound: Boolean(env.DB) });
      }

      if (!env.DB) {
        return jsonResponse(
          {
            ok: false,
            error:
              '尚未綁定 Cloudflare D1 資料庫（變數名稱 DB）。請按 README 指引建立 D1 資料庫並在 wrangler.jsonc 填入 database_id 後重新部署。',
          },
          503
        );
      }

      try {
        await ensureSchema(env.DB);
        const siteUrl = url.origin;

        // GET /api/state
        if (url.pathname === '/api/state' && request.method === 'GET') {
          const state = await readFullState(env.DB, env);
          return jsonResponse({
            ok: true,
            state,
            whatsappText: formatAllSessions(state, siteUrl),
          });
        }

        // POST /api/games/sync-bgg — 從 BoardGameGeek XML API2 同步「已擁有（Owned）」的主遊戲
        if (url.pathname === '/api/games/sync-bgg' && request.method === 'POST') {
          const body = await readJsonBody(request);
          const username =
            String(body.username || env.BGG_USERNAME || DEFAULT_BGG_USERNAME).trim() ||
            DEFAULT_BGG_USERNAME;
          const token = String(env.BGG_API_TOKEN || '').trim();
          const result = await syncBggCollectionToDb(env.DB, {
            username,
            token,
            fetchImpl: env.__BGG_FETCH__ || globalThis.fetch,
            retryDelayMs: env.__BGG_RETRY_DELAY_MS__ ?? 2500,
          });
          if (!result.ok) {
            return jsonResponse({ ok: false, error: result.error }, result.status || 500);
          }
          const state = await readFullState(env.DB, env);
          return jsonResponse({
            ok: true,
            syncMeta: result.meta,
            state,
            whatsappText: formatAllSessions(state, siteUrl),
          });
        }

        // POST /api/games/import-bgg-csv — 匯入 BGG 收藏頁下載的 collection.csv（僅已擁有主遊戲，免 Token）
        if (url.pathname === '/api/games/import-bgg-csv' && request.method === 'POST') {
          const body = await readJsonBody(request);
          const csvText = String(body.csvText || '');
          const username =
            String(body.username || env.BGG_USERNAME || DEFAULT_BGG_USERNAME).trim() ||
            DEFAULT_BGG_USERNAME;
          if (!csvText.trim()) {
            return jsonResponse({ ok: false, error: '請上傳或貼上 BGG 匯出的 CSV 檔案內容。' }, 400);
          }
          const parsed = parseBggCollectionCsv(csvText);
          if (!parsed.length) {
            return jsonResponse(
              {
                ok: false,
                error:
                  'CSV 內找不到符合「已擁有（Own = 1）且非擴充」的主遊戲紀錄，請確認檔案是由 BGG Collection 頁匯出。',
              },
              400
            );
          }
          const meta = await upsertBggGamesIntoDb(env.DB, parsed, {
            username,
            method: 'csv',
          });
          const state = await readFullState(env.DB, env);
          return jsonResponse({
            ok: true,
            syncMeta: meta,
            state,
            whatsappText: formatAllSessions(state, siteUrl),
          });
        }

        // === 遊戲資料庫 API (/api/games) ===
        if (url.pathname === '/api/games' && request.method === 'POST') {
          const {
            name,
            minPlayers = 2,
            maxPlayers = 4,
            scoringRule = 'highest',
            category = '',
          } = await readJsonBody(request);
          const cleanName = String(name || '').trim();
          if (!cleanName) {
            return jsonResponse({ ok: false, error: '請輸入遊戲名稱。' }, 400);
          }

          const dup = await env.DB.prepare(
            'SELECT id FROM games WHERE lower(name) = lower(?)'
          )
            .bind(cleanName)
            .first();
          if (dup) {
            return jsonResponse({ ok: false, error: `遊戲庫內已有「${cleanName}」。` }, 409);
          }

          const minP = Math.max(1, Math.min(30, Number(minPlayers) || 2));
          const maxP = Math.max(minP, Math.min(30, Number(maxPlayers) || 4));
          const rule = scoringRule === 'lowest' ? 'lowest' : 'highest';
          const cleanCat = String(category || '').trim();
          const now = new Date().toISOString();

          const ins = await env.DB.prepare(
            'INSERT INTO games (name, min_players, max_players, scoring_rule, category, created_at) VALUES (?, ?, ?, ?, ?, ?)'
          )
            .bind(cleanName, minP, maxP, rule, cleanCat, now)
            .run();

          let gameId = Number(ins?.meta?.last_row_id);
          if (!gameId) {
            const latest = await env.DB.prepare(
              'SELECT id FROM games ORDER BY id DESC LIMIT 1'
            ).first();
            gameId = Number(latest?.id);
          }

          const state = await readFullState(env.DB);
          const game = state.games.find((g) => g.id === gameId);
          return jsonResponse({
            ok: true,
            game,
            state,
            whatsappText: formatAllSessions(state, siteUrl),
          });
        }

        if (url.pathname === '/api/games' && request.method === 'PUT') {
          const { id, name, minPlayers, maxPlayers, scoringRule, category } =
            await readJsonBody(request);
          const gameId = Number(id);
          const existing = await env.DB.prepare('SELECT * FROM games WHERE id = ?')
            .bind(gameId)
            .first();
          if (!existing) {
            return jsonResponse({ ok: false, error: '找不到該款遊戲紀錄。' }, 404);
          }

          const cleanName = String(name ?? existing.name).trim();
          if (!cleanName) {
            return jsonResponse({ ok: false, error: '遊戲名稱不可為空。' }, 400);
          }
          const dup = await env.DB.prepare(
            'SELECT id FROM games WHERE lower(name) = lower(?) AND id != ?'
          )
            .bind(cleanName, gameId)
            .first();
          if (dup) {
            return jsonResponse({ ok: false, error: `遊戲名稱「${cleanName}」已被使用。` }, 409);
          }

          const minP = Math.max(1, Math.min(30, Number(minPlayers ?? existing.min_players) || 2));
          const maxP = Math.max(minP, Math.min(30, Number(maxPlayers ?? existing.max_players) || 4));
          const rule =
            scoringRule !== undefined
              ? scoringRule === 'lowest'
                ? 'lowest'
                : 'highest'
              : existing.scoring_rule;
          const cleanCat =
            category !== undefined ? String(category).trim() : existing.category;

          await env.DB.prepare(
            'UPDATE games SET name = ?, min_players = ?, max_players = ?, scoring_rule = ?, category = ? WHERE id = ?'
          )
            .bind(cleanName, minP, maxP, rule, cleanCat, gameId)
            .run();

          const state = await readFullState(env.DB);
          return jsonResponse({
            ok: true,
            state,
            whatsappText: formatAllSessions(state, siteUrl),
          });
        }

        if (url.pathname === '/api/games' && request.method === 'DELETE') {
          const { id } = await readJsonBody(request);
          const gameId = Number(id);
          const used = await env.DB.prepare(
            'SELECT COUNT(*) AS cnt FROM matches WHERE game_id = ?'
          )
            .bind(gameId)
            .first();
          if (Number(used?.cnt) > 0) {
            return jsonResponse(
              {
                ok: false,
                error: `此遊戲已有 ${used.cnt} 場對局紀錄綁定，為確保戰績完整無法直接刪除（如需修改名稱請點選「編輯」）。`,
              },
              409
            );
          }

          await env.DB.prepare('DELETE FROM games WHERE id = ?').bind(gameId).run();
          const state = await readFullState(env.DB);
          return jsonResponse({
            ok: true,
            state,
            whatsappText: formatAllSessions(state, siteUrl),
          });
        }

        // === 參與人員資料庫 API (/api/members，以 WhatsApp 電話號碼為基準) ===
        if (url.pathname === '/api/members' && request.method === 'POST') {
          const { phone: rawPhone, name, inGroup = true, source = 'manual' } =
            await readJsonBody(request);
          const phone = normalizePhone(rawPhone);
          if (!phone) {
            return jsonResponse(
              {
                ok: false,
                error: '請輸入有效的 WhatsApp 電話號碼（例如 91234567 或 +852 9123 4567）。',
              },
              400
            );
          }
          const cleanName = String(name || '').trim();
          if (!cleanName) {
            return jsonResponse({ ok: false, error: '請輸入成員顯示名稱／群組暱稱。' }, 400);
          }

          const now = new Date().toISOString();
          await env.DB.prepare(
            `INSERT INTO members (phone, name, source, in_group, updated_at)
             VALUES (?, ?, ?, ?, ?)
             ON CONFLICT(phone) DO UPDATE SET
               name = excluded.name,
               in_group = excluded.in_group,
               updated_at = excluded.updated_at`
          )
            .bind(phone, cleanName, source === 'whatsapp' ? 'whatsapp' : 'manual', inGroup ? 1 : 0, now)
            .run();

          // 同步更新目前預約場次內同電話成員的顯示名稱
          await env.DB.prepare('UPDATE players SET name = ? WHERE member_phone = ?')
            .bind(cleanName, phone)
            .run();

          const state = await readFullState(env.DB);
          const member = state.members.find((m) => m.phone === phone);
          return jsonResponse({
            ok: true,
            member,
            state,
            whatsappText: formatAllSessions(state, siteUrl),
          });
        }

        // POST /api/members/sync — 接收 Railway WhatsApp Bot 批次同步群組內電話名單
        if (url.pathname === '/api/members/sync' && request.method === 'POST') {
          const { members: incoming = [], replaceGroupMembership = false } =
            await readJsonBody(request);
          if (!Array.isArray(incoming)) {
            return jsonResponse({ ok: false, error: 'members 必須為陣列。' }, 400);
          }

          const existingRes = await env.DB.prepare('SELECT phone, name FROM members').all();
          const existingMap = new Map(
            (existingRes.results || []).map((r) => [r.phone, r.name])
          );

          const now = new Date().toISOString();
          const stmts = [];
          const syncedPhones = [];

          if (replaceGroupMembership && incoming.length > 0) {
            stmts.push(
              env.DB.prepare("UPDATE members SET in_group = 0 WHERE source = 'whatsapp'")
            );
          }

          for (const item of incoming) {
            const phone = normalizePhone(item?.phone);
            if (!phone) continue;
            syncedPhones.push(phone);

            const rawName = String(item?.name || '').trim();
            const prevName = existingMap.get(phone);
            const isPlaceholder = !rawName || /^群友\s*\d+$/.test(rawName) || rawName === phone;

            if (!prevName) {
              const initialName = !isPlaceholder ? rawName : `群友 ${phone.slice(-4)}`;
              stmts.push(
                env.DB.prepare(
                  'INSERT OR REPLACE INTO members (phone, name, source, in_group, updated_at) VALUES (?, ?, ?, 1, ?)'
                ).bind(phone, initialName, 'whatsapp', now)
              );
            } else {
              const shouldUpdateName =
                !isPlaceholder && (/^群友\s*\d+$/.test(prevName) || prevName === phone);
              const nextName = shouldUpdateName ? rawName : prevName;
              stmts.push(
                env.DB.prepare(
                  'UPDATE members SET name = ?, in_group = 1, updated_at = ? WHERE phone = ?'
                ).bind(nextName, now, phone)
              );
            }
          }

          if (stmts.length > 0) {
            await env.DB.batch(stmts);
          }

          const state = await readFullState(env.DB);
          return jsonResponse({
            ok: true,
            syncedCount: syncedPhones.length,
            state,
            whatsappText: formatAllSessions(state, siteUrl),
          });
        }

        if (url.pathname === '/api/members' && request.method === 'DELETE') {
          const { phone: rawPhone } = await readJsonBody(request);
          const phone = normalizePhone(rawPhone);
          if (!phone) {
            return jsonResponse({ ok: false, error: '電話號碼格式不正確。' }, 400);
          }

          const used = await env.DB.prepare(
            'SELECT COUNT(*) AS cnt FROM match_results WHERE member_phone = ?'
          )
            .bind(phone)
            .first();
          if (Number(used?.cnt) > 0) {
            return jsonResponse(
              {
                ok: false,
                error: `此電話成員已有 ${used.cnt} 場對局紀錄綁定，無法直接刪除（可點擊「編輯」修改顯示名稱）。`,
              },
              409
            );
          }

          await env.DB.prepare('DELETE FROM members WHERE phone = ?').bind(phone).run();
          const state = await readFullState(env.DB);
          return jsonResponse({
            ok: true,
            state,
            whatsappText: formatAllSessions(state, siteUrl),
          });
        }

        // === 開局預約 API (/api/sessions) ===
        if (url.pathname === '/api/sessions' && request.method === 'POST') {
          const {
            rawDate,
            maxPlayers = 4,
            title = '',
            host = '群友',
            hostPhone = '',
            hostNote = '',
          } = await readJsonBody(request);
          const normalized = normalizeDateInput(rawDate);
          if (!normalized) {
            return jsonResponse(
              { ok: false, error: '日期格式不正確，請使用 日/月 格式（例如 4/1 或 28/12）。' },
              400
            );
          }

          const existing = await findSessionRow(env.DB, normalized.dateKey);
          if (existing) {
            return jsonResponse(
              { ok: false, error: `${existing.date_key} (${existing.weekday}) 已經有局，直接加入即可！` },
              400
            );
          }

          const limit = Math.max(2, Math.min(20, Number(maxPlayers) || 4));
          const cleanHost = String(host || '').trim();
          const cleanTitle = String(title || '').trim() || '自由約開 Game';
          const cleanNote = String(hostNote || '').trim();
          const resolvedPhone = await upsertMemberIfPhoneProvided(env.DB, hostPhone, cleanHost);
          const now = new Date().toISOString();

          const stmts = [
            env.DB.prepare(
              'INSERT INTO sessions (id, date_key, weekday, title, max_players, host, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
            ).bind(
              normalized.isoDate,
              normalized.dateKey,
              normalized.weekday,
              cleanTitle,
              limit,
              cleanHost || '群友',
              now
            ),
          ];

          if (cleanHost) {
            stmts.push(
              env.DB.prepare(
                'INSERT INTO players (session_id, name, member_phone, note, joined_at) VALUES (?, ?, ?, ?, ?)'
              ).bind(normalized.isoDate, cleanHost, resolvedPhone, cleanNote, now)
            );
          }

          await env.DB.batch(stmts);
          const state = await readFullState(env.DB);
          const createdSession = state.sessions.find((s) => s.id === normalized.isoDate);
          if (createdSession) {
            maybeNotifyRailwayBot({
              request,
              env,
              ctx,
              text: `🆕 [網頁同步] *${createdSession.host}* 開咗新局！\n\n${formatSessionBlock(createdSession)}`,
            });
          }
          return jsonResponse({
            ok: true,
            state,
            whatsappText: formatAllSessions(state, siteUrl),
          });
        }

        if (url.pathname === '/api/sessions' && request.method === 'DELETE') {
          const { rawDate } = await readJsonBody(request);
          const session = await findSessionRow(env.DB, rawDate);
          if (!session) {
            return jsonResponse({ ok: false, error: `找不到 ${rawDate} 的開局。` }, 404);
          }

          await env.DB.batch([
            env.DB.prepare('DELETE FROM players WHERE session_id = ?').bind(session.id),
            env.DB.prepare('DELETE FROM sessions WHERE id = ?').bind(session.id),
          ]);

          const state = await readFullState(env.DB);
          maybeNotifyRailwayBot({
            request,
            env,
            ctx,
            text: `🗑️ [網頁同步] 已取消 *${session.date_key} (${session.weekday})* 的開局。`,
          });
          return jsonResponse({
            ok: true,
            state,
            whatsappText: formatAllSessions(state, siteUrl),
          });
        }

        if (url.pathname === '/api/sessions/join' && request.method === 'POST') {
          const { rawDate, playerName, memberPhone = '', note = '' } = await readJsonBody(request);
          const cleanName = String(playerName || '').trim();
          const cleanNote = String(note || '').trim();
          if (!cleanName) {
            return jsonResponse({ ok: false, error: '請先選擇或輸入你的群組暱稱。' }, 400);
          }

          const session = await findSessionRow(env.DB, rawDate);
          if (!session) {
            return jsonResponse({ ok: false, error: `找不到 ${rawDate} 的開局。` }, 404);
          }

          const resolvedPhone = await upsertMemberIfPhoneProvided(env.DB, memberPhone, cleanName);

          const currentPlayersRes = await env.DB.prepare(
            'SELECT id, name, member_phone, note FROM players WHERE session_id = ? ORDER BY id ASC'
          )
            .bind(session.id)
            .all();
          const currentPlayers = currentPlayersRes.results || [];
          const existing = currentPlayers.find(
            (p) =>
              (resolvedPhone && p.member_phone === resolvedPhone) ||
              p.name.toLowerCase() === cleanName.toLowerCase()
          );

          let updatedNote = false;
          let becameFull = false;

          if (existing) {
            await env.DB.prepare(
              'UPDATE players SET note = ?, member_phone = CASE WHEN ? != "" THEN ? ELSE member_phone END WHERE id = ?'
            )
              .bind(cleanNote, resolvedPhone, resolvedPhone, existing.id)
              .run();
            updatedNote = true;
          } else {
            if (currentPlayers.length >= Number(session.max_players)) {
              return jsonResponse(
                {
                  ok: false,
                  error: `${session.date_key} (${session.weekday}) 已滿人（${currentPlayers.length}/${session.max_players}）！`,
                },
                409
              );
            }
            await env.DB.prepare(
              'INSERT INTO players (session_id, name, member_phone, note, joined_at) VALUES (?, ?, ?, ?, ?)'
            )
              .bind(session.id, cleanName, resolvedPhone, cleanNote, new Date().toISOString())
              .run();
            becameFull = currentPlayers.length + 1 === Number(session.max_players);
          }

          const state = await readFullState(env.DB);
          const updatedSession = state.sessions.find((s) => s.id === session.id);
          if (updatedSession) {
            const fullTag = becameFull
              ? `\n🎉 *${updatedSession.dateKey} 滿 ${updatedSession.maxPlayers} 人成團啦！*`
              : '';
            const actionText = updatedNote
              ? `📝 [網頁同步] *${cleanName}* 更新了 *${updatedSession.dateKey}* 的備註`
              : `✅ [網頁同步] *${cleanName}* 已加入 *${updatedSession.dateKey} (${updatedSession.weekday})*！`;
            maybeNotifyRailwayBot({
              request,
              env,
              ctx,
              text: `${actionText}${fullTag}\n\n${formatSessionBlock(updatedSession)}`,
            });
          }
          return jsonResponse({
            ok: true,
            updatedNote,
            becameFull,
            state,
            whatsappText: formatAllSessions(state, siteUrl),
          });
        }

        if (url.pathname === '/api/sessions/leave' && request.method === 'POST') {
          const { rawDate, playerName, memberPhone = '' } = await readJsonBody(request);
          const cleanName = String(playerName || '').trim();
          const normPhone = normalizePhone(memberPhone) || '';
          const session = await findSessionRow(env.DB, rawDate);
          if (!session) {
            return jsonResponse({ ok: false, error: `找不到 ${rawDate} 的開局。` }, 404);
          }

          const existing = await env.DB.prepare(
            'SELECT id FROM players WHERE session_id = ? AND ((? != "" AND member_phone = ?) OR lower(name) = lower(?))'
          )
            .bind(session.id, normPhone, normPhone, cleanName)
            .first();
          if (!existing) {
            return jsonResponse(
              { ok: false, error: `${cleanName || normPhone} 目前不在 ${session.date_key} 名單內。` },
              404
            );
          }

          await env.DB.prepare('DELETE FROM players WHERE id = ?').bind(existing.id).run();
          const state = await readFullState(env.DB);
          const updatedSession = state.sessions.find((s) => s.id === session.id);
          if (updatedSession) {
            maybeNotifyRailwayBot({
              request,
              env,
              ctx,
              text: `👋 [網頁同步] *${cleanName}* 已退出 *${updatedSession.dateKey} (${updatedSession.weekday})*。\n\n${formatSessionBlock(updatedSession)}`,
            });
          }
          return jsonResponse({
            ok: true,
            state,
            whatsappText: formatAllSessions(state, siteUrl),
          });
        }

        if (url.pathname === '/api/sessions/switch' && request.method === 'POST') {
          const { fromDate, toDate, playerName, memberPhone = '', note = null } =
            await readJsonBody(request);
          const cleanName = String(playerName || '').trim();
          const normPhone = normalizePhone(memberPhone) || '';

          const src = await findSessionRow(env.DB, fromDate);
          const dst = await findSessionRow(env.DB, toDate);
          if (!src) return jsonResponse({ ok: false, error: `找不到原日期 ${fromDate} 的開局。` }, 404);
          if (!dst) return jsonResponse({ ok: false, error: `找不到目標日期 ${toDate} 的開局。` }, 404);
          if (src.id === dst.id) {
            return jsonResponse({ ok: false, error: '原日期與目標日期相同，無需轉場。' }, 400);
          }

          const [srcPlayer, dstPlayersRes] = await Promise.all([
            env.DB.prepare(
              'SELECT id, name, member_phone, note FROM players WHERE session_id = ? AND ((? != "" AND member_phone = ?) OR lower(name) = lower(?))'
            )
              .bind(src.id, normPhone, normPhone, cleanName)
              .first(),
            env.DB.prepare('SELECT id, name, member_phone FROM players WHERE session_id = ?')
              .bind(dst.id)
              .all(),
          ]);

          if (!srcPlayer) {
            return jsonResponse(
              { ok: false, error: `${cleanName} 不在 ${src.date_key} 名單內。` },
              404
            );
          }

          const dstPlayers = dstPlayersRes.results || [];
          const pPhone = srcPlayer.member_phone || normPhone;
          if (
            dstPlayers.some(
              (p) =>
                (pPhone && p.member_phone === pPhone) ||
                p.name.toLowerCase() === srcPlayer.name.toLowerCase()
            )
          ) {
            return jsonResponse(
              { ok: false, error: `${srcPlayer.name} 已經在 ${dst.date_key} 名單內了！` },
              409
            );
          }
          if (dstPlayers.length >= Number(dst.max_players)) {
            return jsonResponse(
              {
                ok: false,
                error: `目標日期 ${dst.date_key} 已滿人（${dstPlayers.length}/${dst.max_players}），因此保留你原本在 ${src.date_key} 的位置。`,
              },
              409
            );
          }

          const nextNote =
            note !== null && String(note).trim() !== '' ? String(note).trim() : srcPlayer.note;
          await env.DB.batch([
            env.DB.prepare('DELETE FROM players WHERE id = ?').bind(srcPlayer.id),
            env.DB.prepare(
              'INSERT INTO players (session_id, name, member_phone, note, joined_at) VALUES (?, ?, ?, ?, ?)'
            ).bind(dst.id, srcPlayer.name, pPhone, nextNote, new Date().toISOString()),
          ]);

          const becameFull = dstPlayers.length + 1 === Number(dst.max_players);
          const state = await readFullState(env.DB);
          const toSession = state.sessions.find((s) => s.id === dst.id);
          if (toSession) {
            const fullTag = becameFull
              ? `\n🎉 *${toSession.dateKey} 滿 ${toSession.maxPlayers} 人成團啦！*`
              : '';
            maybeNotifyRailwayBot({
              request,
              env,
              ctx,
              text: `🔄 [網頁同步] *${srcPlayer.name}* 由 *${src.date_key}* 轉場到 *${toSession.dateKey}*！${fullTag}\n\n${formatSessionBlock(toSession)}`,
            });
          }
          return jsonResponse({
            ok: true,
            becameFull,
            state,
            whatsappText: formatAllSessions(state, siteUrl),
          });
        }

        // === 對局紀錄 API (/api/matches) — 僅限網頁版呼叫，且必須對應遊戲資料庫與人員電話資料庫 ===
        if (url.pathname === '/api/matches' && request.method === 'POST') {
          if (request.headers.get('x-source') === 'whatsapp-bot') {
            return jsonResponse(
              { ok: false, error: '記局功能僅限於網頁版進行。' },
              403
            );
          }

          const {
            rawDate,
            gameId,
            gameNote = '',
            results,
            recordedBy = '群友',
          } = await readJsonBody(request);
          const normalized = rawDate
            ? normalizeDateInput(String(rawDate))
            : normalizeDateInput(`${new Date().getDate()}/${new Date().getMonth() + 1}`);
          if (!normalized) {
            return jsonResponse(
              { ok: false, error: '日期格式不正確，請選擇有效日期。' },
              400
            );
          }

          const numericGameId = Number(gameId);
          if (!Number.isInteger(numericGameId) || numericGameId <= 0) {
            return jsonResponse({ ok: false, error: '請從「遊戲資料庫」選擇對局遊戲。' }, 400);
          }

          const gameRow = await env.DB.prepare(
            'SELECT id, name, scoring_rule FROM games WHERE id = ?'
          )
            .bind(numericGameId)
            .first();
          if (!gameRow) {
            return jsonResponse(
              { ok: false, error: '所選遊戲不在遊戲資料庫內，請先將遊戲加入遊戲庫。' },
              400
            );
          }

          if (!Array.isArray(results) || results.length < 2) {
            return jsonResponse(
              { ok: false, error: '請從「參與人員資料庫」至少選擇 2 位成員並輸入分數。' },
              400
            );
          }

          const membersRes = await env.DB.prepare('SELECT phone, name FROM members').all();
          const validPhones = new Set((membersRes.results || []).map((m) => m.phone));

          const validatedResults = [];
          const seenPhones = new Set();

          for (const item of results) {
            const phone = normalizePhone(String(item?.memberPhone || item?.phone || ''));
            const scoreNum = Number(item?.score);
            if (!phone || !validPhones.has(phone)) {
              return jsonResponse(
                {
                  ok: false,
                  error: `參與人員（${item?.memberPhone || '未選擇'}）不在人員資料庫內，請從人員庫選取或先新增該成員電話。`,
                },
                400
              );
            }
            if (seenPhones.has(phone)) {
              return jsonResponse(
                { ok: false, error: `同一場對局內重複選取了相同電話成員（${formatPhoneDisplay(phone)}）。` },
                400
              );
            }
            if (!Number.isFinite(scoreNum)) {
              return jsonResponse({ ok: false, error: '請為每位參與人員輸入有效的數字分數。' }, 400);
            }
            seenPhones.add(phone);
            validatedResults.push({ memberPhone: phone, score: scoreNum });
          }

          const cleanGameNote = String(gameNote || '').trim().slice(0, 160);
          const cleanRecorder = String(recordedBy || '').trim() || '群友';
          const now = new Date().toISOString();

          const insertMatch = await env.DB.prepare(
            'INSERT INTO matches (iso_date, date_key, weekday, game_id, game_note, recorded_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
          )
            .bind(
              normalized.isoDate,
              normalized.dateKey,
              normalized.weekday,
              numericGameId,
              cleanGameNote,
              cleanRecorder,
              now
            )
            .run();

          let matchId = Number(insertMatch?.meta?.last_row_id);
          if (!matchId) {
            const latestRow = await env.DB.prepare(
              'SELECT id FROM matches ORDER BY id DESC LIMIT 1'
            ).first();
            matchId = Number(latestRow?.id);
          }

          await env.DB.batch(
            validatedResults.map((r) =>
              env.DB.prepare(
                'INSERT INTO match_results (match_id, member_phone, score) VALUES (?, ?, ?)'
              ).bind(matchId, r.memberPhone, r.score)
            )
          );

          const state = await readFullState(env.DB, env);
          const createdMatch = state.matches.find((m) => m.id === matchId) || state.matches[0];
          if (createdMatch) {
            maybeNotifyRailwayBot({
              request,
              env,
              ctx,
              text: `🏆 [網頁記局] *${cleanRecorder}* 記錄咗新對局戰績！\n\n${formatMatchBlock(createdMatch)}`,
            });
          }

          return jsonResponse({
            ok: true,
            match: createdMatch,
            state,
            whatsappText: formatAllSessions(state, siteUrl),
          });
        }

        if (url.pathname === '/api/matches' && request.method === 'DELETE') {
          const { id } = await readJsonBody(request);
          const matchId = Number(id);
          if (!Number.isInteger(matchId) || matchId <= 0) {
            return jsonResponse({ ok: false, error: '請提供有效的對局編號。' }, 400);
          }

          const existing = await env.DB.prepare('SELECT id FROM matches WHERE id = ?')
            .bind(matchId)
            .first();
          if (!existing) {
            return jsonResponse({ ok: false, error: `找不到編號 #${matchId} 的對局紀錄。` }, 404);
          }

          await env.DB.batch([
            env.DB.prepare('DELETE FROM match_results WHERE match_id = ?').bind(matchId),
            env.DB.prepare('DELETE FROM matches WHERE id = ?').bind(matchId),
          ]);

          const state = await readFullState(env.DB, env);
          return jsonResponse({
            ok: true,
            deletedId: matchId,
            state,
            whatsappText: formatAllSessions(state, siteUrl),
          });
        }

        // PUT /api/venue
        if (url.pathname === '/api/venue' && request.method === 'PUT') {
          const body = await readJsonBody(request);
          const current = await readFullState(env.DB, env);
          const nextGroupName =
            typeof body.groupName === 'string' && body.groupName.trim()
              ? body.groupName.trim()
              : current.groupName;

          const nextVenue = {
            location:
              typeof body.location === 'string' && body.location.trim()
                ? body.location.trim()
                : current.venueInfo.location,
            fee:
              typeof body.fee === 'string' && body.fee.trim()
                ? body.fee.trim()
                : current.venueInfo.fee,
            hours:
              typeof body.hours === 'string' && body.hours.trim()
                ? body.hours.trim()
                : current.venueInfo.hours,
            rules: Array.isArray(body.rules)
              ? body.rules.map((r) => String(r).trim()).filter(Boolean)
              : current.venueInfo.rules,
          };

          await env.DB.batch([
            env.DB.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').bind(
              'group_name',
              nextGroupName
            ),
            env.DB.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').bind(
              'venue_info',
              JSON.stringify(nextVenue)
            ),
          ]);

          const state = await readFullState(env.DB, env);
          return jsonResponse({
            ok: true,
            state,
            whatsappText: formatAllSessions(state, siteUrl),
          });
        }

        return jsonResponse({ ok: false, error: '找不到對應的 API 路徑' }, 404);
      } catch (err) {
        return jsonResponse(
          { ok: false, error: `伺服器處理失敗：${err?.message || String(err)}` },
          500
        );
      }
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }
    return new Response('Not Found', { status: 404 });
  },

  // Cloudflare Cron Trigger：每日自動從 BoardGameGeek 同步「已擁有（Owned）」的主遊戲
  async scheduled(event, env, ctx) {
    if (!env.DB) return;
    const token = String(env.BGG_API_TOKEN || '').trim();
    if (!token) return;

    const job = (async () => {
      await ensureSchema(env.DB);
      const username = String(env.BGG_USERNAME || DEFAULT_BGG_USERNAME).trim() || DEFAULT_BGG_USERNAME;
      await syncBggCollectionToDb(env.DB, {
        username,
        token,
        fetchImpl: env.__BGG_FETCH__ || globalThis.fetch,
        retryDelayMs: env.__BGG_RETRY_DELAY_MS__ ?? 3000,
      });
    })();

    if (ctx && typeof ctx.waitUntil === 'function') {
      ctx.waitUntil(job);
    } else {
      await job;
    }
  },
};
