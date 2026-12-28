import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import worker, { resetSchemaCacheForTests } from '../src/worker.js';

/**
 * 使用 Node 内置 SQLite 完整模拟 Cloudflare D1 接口（prepare / bind / first / all / run / batch）
 */
function createMockD1() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys = ON;');

  function makeStatement(sql, params = []) {
    return {
      bind(...args) {
        return makeStatement(sql, args);
      },
      async first() {
        const stmt = sqlite.prepare(sql);
        const row = stmt.get(...params);
        return row ?? null;
      },
      async all() {
        const stmt = sqlite.prepare(sql);
        const results = stmt.all(...params);
        return { results, success: true };
      },
      async run() {
        const stmt = sqlite.prepare(sql);
        const info = stmt.run(...params);
        return { success: true, meta: { changes: info.changes } };
      },
      _executeForBatch() {
        const trimmed = sql.trim().toUpperCase();
        const stmt = sqlite.prepare(sql);
        if (trimmed.startsWith('SELECT')) {
          return { results: stmt.all(...params), success: true };
        }
        const info = stmt.run(...params);
        return { results: [], success: true, meta: { changes: info.changes } };
      },
    };
  }

  return {
    prepare(sql) {
      return makeStatement(sql);
    },
    async batch(statements) {
      sqlite.exec('BEGIN');
      try {
        const out = statements.map((s) => s._executeForBatch());
        sqlite.exec('COMMIT');
        return out;
      } catch (err) {
        sqlite.exec('ROLLBACK');
        throw err;
      }
    },
  };
}

async function req(env, path, method = 'GET', body = null) {
  const request = new Request(`https://everbiu-bg.workers.dev${path}`, {
    method,
    headers: body ? { 'content-type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const res = await worker.fetch(request, env);
  const data = await res.json();
  return { status: res.status, data };
}

test('returns helpful 503 error when D1 binding is missing', async () => {
  resetSchemaCacheForTests();
  const { status, data } = await req({}, '/api/state');
  assert.equal(status, 503);
  assert.equal(data.ok, false);
  assert.match(data.error, /D1/);
});

test('auto-creates schema, seeds initial sessions, and supports full booking lifecycle', async () => {
  resetSchemaCacheForTests();
  const env = { DB: createMockD1() };

  // 1. GET /api/state seeds initial 4 sessions
  const init = await req(env, '/api/state');
  assert.equal(init.status, 200);
  assert.equal(init.data.ok, true);
  assert.equal(init.data.state.sessions.length, 4);
  assert.match(init.data.whatsappText, /28\/12 \(星期一\)/);
  assert.match(init.data.whatsappText, /https:\/\/everbiu-bg\.workers\.dev/);

  // 2. POST /api/sessions creates a new 6-player session
  const created = await req(env, '/api/sessions', 'POST', {
    rawDate: '2027-01-04',
    maxPlayers: 6,
    title: '血染钟楼',
    host: 'Lara@botc',
    hostNote: '19:00',
  });
  assert.equal(created.status, 200);
  const s41 = created.data.state.sessions.find((s) => s.dateKey === '4/1');
  assert.equal(s41.weekday, '星期一');
  assert.equal(s41.maxPlayers, 6);
  assert.equal(s41.players[0].name, 'Lara@botc');
  assert.equal(s41.players[0].note, '19:00');

  // 3. POST /api/sessions/join joins, updates note, and enforces full capacity
  const j1 = await req(env, '/api/sessions/join', 'POST', {
    rawDate: '30/12',
    playerName: 'Janette@bg',
    note: '19:15',
  });
  assert.equal(j1.status, 200);
  assert.equal(j1.data.updatedNote, false);
  assert.equal(j1.data.becameFull, false);

  const j2 = await req(env, '/api/sessions/join', 'POST', {
    rawDate: '30/12',
    playerName: 'Janette@bg',
    note: '19:30 Catan',
  });
  assert.equal(j2.status, 200);
  assert.equal(j2.data.updatedNote, true);

  const j3 = await req(env, '/api/sessions/join', 'POST', {
    rawDate: '30/12',
    playerName: 'Kelvin',
    note: '',
  });
  assert.equal(j3.status, 200);
  assert.equal(j3.data.becameFull, true);

  const jFull = await req(env, '/api/sessions/join', 'POST', {
    rawDate: '30/12',
    playerName: 'Sam',
    note: '',
  });
  assert.equal(jFull.status, 409);
  assert.match(jFull.data.error, /已满人/);

  // 4. POST /api/sessions/switch atomically blocks full target and succeeds on open target
  const swFail = await req(env, '/api/sessions/switch', 'POST', {
    fromDate: '30/12',
    toDate: '28/12',
    playerName: 'Kelvin',
  });
  assert.equal(swFail.status, 409);
  assert.match(swFail.data.error, /已满人/);

  const swOk = await req(env, '/api/sessions/switch', 'POST', {
    fromDate: '30/12',
    toDate: '29/12',
    playerName: 'Kelvin',
    note: '20:00',
  });
  assert.equal(swOk.status, 200);
  const s29 = swOk.data.state.sessions.find((s) => s.dateKey === '29/12');
  assert.ok(s29.players.some((p) => p.name === 'Kelvin' && p.note === '20:00'));

  // 5. POST /api/sessions/leave removes player
  const left = await req(env, '/api/sessions/leave', 'POST', {
    rawDate: '29/12',
    playerName: 'Kelvin',
  });
  assert.equal(left.status, 200);
  const s29After = left.data.state.sessions.find((s) => s.dateKey === '29/12');
  assert.ok(!s29After.players.some((p) => p.name === 'Kelvin'));

  // 6. PUT /api/venue updates venue and rules
  const venueUpd = await req(env, '/api/venue', 'PUT', {
    groupName: 'Everbiu BG 約戰交流區',
    location: '旺角好景商业中心 1502 室',
    fee: 'HK$80 / 位',
    hours: '平日 19:00–23:30',
    rules: ['4 人成团', '临时退出请提前通知'],
  });
  assert.equal(venueUpd.status, 200);
  assert.equal(venueUpd.data.state.venueInfo.location, '旺角好景商业中心 1502 室');

  // 7. DELETE /api/sessions deletes session cleanly
  const del = await req(env, '/api/sessions', 'DELETE', { rawDate: '4/1' });
  assert.equal(del.status, 200);
  assert.ok(!del.data.state.sessions.some((s) => s.dateKey === '4/1'));
});
