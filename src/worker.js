const WEEKDAYS_ZH = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];

const DEFAULT_GROUP_NAME = 'Everbiu BG 約戰交流區';

const DEFAULT_VENUE_INFO = {
  location: '旺角／油麻地 Party Room（点上方「场地与规则」即可随时更新实际地址）',
  fee: '约 HK$70 / 位（平日晚间；实际按当日开局人数平分）',
  hours: '平日 19:00–23:30｜周末及公众假期 14:00–23:00',
  rules: [
    '一般默认 4 人成团，开局时可自定义人数上限（例如 6 人 / 8 人）',
    '报名时可附上预计到达时间（如 19:00）或想玩的桌游名称',
    '如需转场或临时退出，请尽早在网页更新方便其他群友补位',
  ],
};

/**
 * 将日期（支持 "28/12"、"3/1"、"2026-12-28"）标准化为 { dateKey, isoDate, weekday }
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
    const linkLine = siteUrl ? `\n🌐 预约网页：${siteUrl}` : '';
    return `🎲 *${state.groupName} — 約開 Game 名單*\n\n目前暂无开局日期，打开预约网页即可发起第一局！${linkLine}`;
  }
  const body = state.sessions.map(formatSessionBlock).join('\n\n');
  const linkLine = siteUrl ? `\n\n🌐 在线看空位 / 一键报名：\n${siteUrl}` : '';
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
      'access-control-allow-headers': 'Content-Type',
    },
  });
}

let schemaReady = false;

async function ensureSchema(db) {
  if (schemaReady) return;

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
      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      )
    `),
  ]);

  const initFlag = await db
    .prepare('SELECT value FROM settings WHERE key = ?')
    .bind('initialized')
    .first();

  if (!initFlag) {
    const now = new Date().toISOString();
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
      // 预置示例局方便首次部署后立即看到效果（可在网页随时删除）
      db
        .prepare(
          'INSERT OR IGNORE INTO sessions (id, date_key, weekday, title, max_players, host, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
        )
        .bind('2026-12-28', '28/12', '星期一', '平日收工 Board Game 局', 4, 'Wayne', now),
      db
        .prepare(
          'INSERT OR IGNORE INTO sessions (id, date_key, weekday, title, max_players, host, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
        )
        .bind('2026-12-29', '29/12', '星期二', '轻松策略局', 4, 'Wayne', now),
      db
        .prepare(
          'INSERT OR IGNORE INTO sessions (id, date_key, weekday, title, max_players, host, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
        )
        .bind('2026-12-30', '30/12', '星期三', '中策 / 派对游戏局', 4, 'Wayne', now),
      db
        .prepare(
          'INSERT OR IGNORE INTO sessions (id, date_key, weekday, title, max_players, host, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
        )
        .bind('2027-01-03', '3/1', '星期日', '周末全日桌游局', 4, 'Wayne', now),
      db
        .prepare('INSERT OR IGNORE INTO players (session_id, name, note, joined_at) VALUES (?, ?, ?, ?)')
        .bind('2026-12-28', 'Wayne', '', now),
      db
        .prepare('INSERT OR IGNORE INTO players (session_id, name, note, joined_at) VALUES (?, ?, ?, ?)')
        .bind('2026-12-28', 'Allan Koh', '', now),
      db
        .prepare('INSERT OR IGNORE INTO players (session_id, name, note, joined_at) VALUES (?, ?, ?, ?)')
        .bind('2026-12-28', 'KY', '19:00', now),
      db
        .prepare('INSERT OR IGNORE INTO players (session_id, name, note, joined_at) VALUES (?, ?, ?, ?)')
        .bind('2026-12-28', 'kc', '', now),
      db
        .prepare('INSERT OR IGNORE INTO players (session_id, name, note, joined_at) VALUES (?, ?, ?, ?)')
        .bind('2026-12-29', 'Wayne', '', now),
      db
        .prepare('INSERT OR IGNORE INTO players (session_id, name, note, joined_at) VALUES (?, ?, ?, ?)')
        .bind('2026-12-30', 'Wayne', '', now),
      db
        .prepare('INSERT OR IGNORE INTO players (session_id, name, note, joined_at) VALUES (?, ?, ?, ?)')
        .bind('2026-12-30', 'Allan Koh', '', now),
      db
        .prepare('INSERT OR IGNORE INTO players (session_id, name, note, joined_at) VALUES (?, ?, ?, ?)')
        .bind('2027-01-03', 'Wayne', '', now),
    ]);
  }

  schemaReady = true;
}

async function readFullState(db) {
  const [settingsRes, sessionsRes, playersRes] = await db.batch([
    db.prepare('SELECT key, value FROM settings'),
    db.prepare(
      'SELECT id, date_key, weekday, title, max_players, host, created_at FROM sessions ORDER BY id ASC'
    ),
    db.prepare('SELECT id, session_id, name, note, joined_at FROM players ORDER BY id ASC'),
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

  const playersBySession = new Map();
  for (const row of playersRes.results || []) {
    if (!playersBySession.has(row.session_id)) {
      playersBySession.set(row.session_id, []);
    }
    playersBySession.get(row.session_id).push({
      name: row.name,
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

  return {
    groupName: settingsMap.group_name || DEFAULT_GROUP_NAME,
    venueInfo,
    sessions,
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
  async fetch(request, env) {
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
              '尚未绑定 Cloudflare D1 数据库（变量名 DB）。请按 README 指引创建 D1 数据库并在 wrangler.jsonc 填入 database_id 后重新部署。',
          },
          503
        );
      }

      try {
        await ensureSchema(env.DB);
        const siteUrl = url.origin;

        // GET /api/state
        if (url.pathname === '/api/state' && request.method === 'GET') {
          const state = await readFullState(env.DB);
          return jsonResponse({
            ok: true,
            state,
            whatsappText: formatAllSessions(state, siteUrl),
          });
        }

        // POST /api/sessions — 开新局
        if (url.pathname === '/api/sessions' && request.method === 'POST') {
          const { rawDate, maxPlayers = 4, title = '', host = '群友', hostNote = '' } =
            await readJsonBody(request);
          const normalized = normalizeDateInput(rawDate);
          if (!normalized) {
            return jsonResponse(
              { ok: false, error: '日期格式不正确，请使用 日/月 格式（例如 4/1 或 28/12）。' },
              400
            );
          }

          const existing = await findSessionRow(env.DB, normalized.dateKey);
          if (existing) {
            return jsonResponse(
              { ok: false, error: `${existing.date_key} (${existing.weekday}) 已经有局，直接加入即可！` },
              400
            );
          }

          const limit = Math.max(2, Math.min(20, Number(maxPlayers) || 4));
          const cleanHost = String(host || '').trim();
          const cleanTitle = String(title || '').trim() || '自由約開 Game';
          const cleanNote = String(hostNote || '').trim();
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
                'INSERT INTO players (session_id, name, note, joined_at) VALUES (?, ?, ?, ?)'
              ).bind(normalized.isoDate, cleanHost, cleanNote, now)
            );
          }

          await env.DB.batch(stmts);
          const state = await readFullState(env.DB);
          return jsonResponse({
            ok: true,
            state,
            whatsappText: formatAllSessions(state, siteUrl),
          });
        }

        // DELETE /api/sessions — 删除某日开局
        if (url.pathname === '/api/sessions' && request.method === 'DELETE') {
          const { rawDate } = await readJsonBody(request);
          const session = await findSessionRow(env.DB, rawDate);
          if (!session) {
            return jsonResponse({ ok: false, error: `找不到 ${rawDate} 的开局。` }, 404);
          }

          await env.DB.batch([
            env.DB.prepare('DELETE FROM players WHERE session_id = ?').bind(session.id),
            env.DB.prepare('DELETE FROM sessions WHERE id = ?').bind(session.id),
          ]);

          const state = await readFullState(env.DB);
          return jsonResponse({
            ok: true,
            state,
            whatsappText: formatAllSessions(state, siteUrl),
          });
        }

        // POST /api/sessions/join — 加入或更新备注
        if (url.pathname === '/api/sessions/join' && request.method === 'POST') {
          const { rawDate, playerName, note = '' } = await readJsonBody(request);
          const cleanName = String(playerName || '').trim();
          const cleanNote = String(note || '').trim();
          if (!cleanName) {
            return jsonResponse({ ok: false, error: '请先输入你的群组昵称。' }, 400);
          }

          const session = await findSessionRow(env.DB, rawDate);
          if (!session) {
            return jsonResponse({ ok: false, error: `找不到 ${rawDate} 的开局。` }, 404);
          }

          const currentPlayersRes = await env.DB.prepare(
            'SELECT id, name, note FROM players WHERE session_id = ? ORDER BY id ASC'
          )
            .bind(session.id)
            .all();
          const currentPlayers = currentPlayersRes.results || [];
          const existing = currentPlayers.find(
            (p) => p.name.toLowerCase() === cleanName.toLowerCase()
          );

          let updatedNote = false;
          let becameFull = false;

          if (existing) {
            await env.DB.prepare('UPDATE players SET note = ? WHERE id = ?')
              .bind(cleanNote, existing.id)
              .run();
            updatedNote = true;
          } else {
            if (currentPlayers.length >= Number(session.max_players)) {
              return jsonResponse(
                {
                  ok: false,
                  error: `${session.date_key} (${session.weekday}) 已满人（${currentPlayers.length}/${session.max_players}）！`,
                },
                409
              );
            }
            await env.DB.prepare(
              'INSERT INTO players (session_id, name, note, joined_at) VALUES (?, ?, ?, ?)'
            )
              .bind(session.id, cleanName, cleanNote, new Date().toISOString())
              .run();
            becameFull = currentPlayers.length + 1 === Number(session.max_players);
          }

          const state = await readFullState(env.DB);
          return jsonResponse({
            ok: true,
            updatedNote,
            becameFull,
            state,
            whatsappText: formatAllSessions(state, siteUrl),
          });
        }

        // POST /api/sessions/leave — 退出某局
        if (url.pathname === '/api/sessions/leave' && request.method === 'POST') {
          const { rawDate, playerName } = await readJsonBody(request);
          const cleanName = String(playerName || '').trim();
          const session = await findSessionRow(env.DB, rawDate);
          if (!session) {
            return jsonResponse({ ok: false, error: `找不到 ${rawDate} 的开局。` }, 404);
          }

          const existing = await env.DB.prepare(
            'SELECT id FROM players WHERE session_id = ? AND lower(name) = lower(?)'
          )
            .bind(session.id, cleanName)
            .first();
          if (!existing) {
            return jsonResponse(
              { ok: false, error: `${cleanName} 目前不在 ${session.date_key} 名单内。` },
              404
            );
          }

          await env.DB.prepare('DELETE FROM players WHERE id = ?').bind(existing.id).run();
          const state = await readFullState(env.DB);
          return jsonResponse({
            ok: true,
            state,
            whatsappText: formatAllSessions(state, siteUrl),
          });
        }

        // POST /api/sessions/switch — 原子一键转场
        if (url.pathname === '/api/sessions/switch' && request.method === 'POST') {
          const { fromDate, toDate, playerName, note = null } = await readJsonBody(request);
          const cleanName = String(playerName || '').trim();

          const src = await findSessionRow(env.DB, fromDate);
          const dst = await findSessionRow(env.DB, toDate);
          if (!src) return jsonResponse({ ok: false, error: `找不到原日期 ${fromDate} 的开局。` }, 404);
          if (!dst) return jsonResponse({ ok: false, error: `找不到目标日期 ${toDate} 的开局。` }, 404);
          if (src.id === dst.id) {
            return jsonResponse({ ok: false, error: '原日期与目标日期相同，无需转场。' }, 400);
          }

          const [srcPlayer, dstPlayersRes] = await Promise.all([
            env.DB.prepare(
              'SELECT id, name, note FROM players WHERE session_id = ? AND lower(name) = lower(?)'
            )
              .bind(src.id, cleanName)
              .first(),
            env.DB.prepare('SELECT id, name FROM players WHERE session_id = ?')
              .bind(dst.id)
              .all(),
          ]);

          if (!srcPlayer) {
            return jsonResponse(
              { ok: false, error: `${cleanName} 不在 ${src.date_key} 名单内。` },
              404
            );
          }

          const dstPlayers = dstPlayersRes.results || [];
          if (dstPlayers.some((p) => p.name.toLowerCase() === cleanName.toLowerCase())) {
            return jsonResponse(
              { ok: false, error: `${cleanName} 已经在 ${dst.date_key} 名单内了！` },
              409
            );
          }
          if (dstPlayers.length >= Number(dst.max_players)) {
            return jsonResponse(
              {
                ok: false,
                error: `目标日期 ${dst.date_key} 已满人（${dstPlayers.length}/${dst.max_players}），因此保留你原本在 ${src.date_key} 的位置。`,
              },
              409
            );
          }

          const nextNote = note !== null && String(note).trim() !== '' ? String(note).trim() : srcPlayer.note;
          await env.DB.batch([
            env.DB.prepare('DELETE FROM players WHERE id = ?').bind(srcPlayer.id),
            env.DB.prepare(
              'INSERT INTO players (session_id, name, note, joined_at) VALUES (?, ?, ?, ?)'
            ).bind(dst.id, srcPlayer.name, nextNote, new Date().toISOString()),
          ]);

          const state = await readFullState(env.DB);
          return jsonResponse({
            ok: true,
            becameFull: dstPlayers.length + 1 === Number(dst.max_players),
            state,
            whatsappText: formatAllSessions(state, siteUrl),
          });
        }

        // PUT /api/venue — 更新群组名称或场地与规则
        if (url.pathname === '/api/venue' && request.method === 'PUT') {
          const body = await readJsonBody(request);
          const current = await readFullState(env.DB);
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

          const state = await readFullState(env.DB);
          return jsonResponse({
            ok: true,
            state,
            whatsappText: formatAllSessions(state, siteUrl),
          });
        }

        return jsonResponse({ ok: false, error: 'Not Found' }, 404);
      } catch (err) {
        return jsonResponse(
          { ok: false, error: `服务器处理失败：${err?.message || String(err)}` },
          500
        );
      }
    }

    // 非 API 请求交由 Cloudflare Static Assets 返回前端页面
    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }
    return new Response('Not Found', { status: 404 });
  },
};
