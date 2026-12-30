import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import worker, {
  resetSchemaCacheForTests,
  normalizePhone,
  formatPhoneDisplay,
} from '../src/worker.js';

/**
 * 使用 Node 內建 SQLite 完整模擬 Cloudflare D1 介面（prepare / bind / first / all / run / batch）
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
        return {
          success: true,
          meta: {
            changes: info.changes,
            last_row_id: Number(info.lastInsertRowid || 0),
          },
        };
      },
      _executeForBatch() {
        const trimmed = sql.trim().toUpperCase();
        const stmt = sqlite.prepare(sql);
        if (trimmed.startsWith('SELECT')) {
          return { results: stmt.all(...params), success: true };
        }
        const info = stmt.run(...params);
        return {
          results: [],
          success: true,
          meta: {
            changes: info.changes,
            last_row_id: Number(info.lastInsertRowid || 0),
          },
        };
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

async function req(env, path, method = 'GET', body = null, extraHeaders = {}) {
  const headers = { ...extraHeaders };
  if (body) headers['content-type'] = 'application/json';
  const request = new Request(`https://everbiu-bg.workers.dev${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const res = await worker.fetch(request, env, { waitUntil() {} });
  const data = await res.json();
  return { status: res.status, data };
}

test('normalizePhone standardizes WhatsApp JIDs and 8-digit HK mobile numbers while ignoring @lid', () => {
  assert.equal(normalizePhone('85291234567:12@s.whatsapp.net'), '85291234567');
  assert.equal(normalizePhone('+852 9123-4567'), '85291234567');
  assert.equal(normalizePhone('9123 4567'), '85291234567');
  assert.equal(normalizePhone('1234567890123@lid'), null);
  assert.equal(formatPhoneDisplay('85291234567'), '+852 9123 4567');
});

test('returns helpful 503 error when D1 binding is missing', async () => {
  resetSchemaCacheForTests();
  const { status, data } = await req({}, '/api/state');
  assert.equal(status, 503);
  assert.equal(data.ok, false);
  assert.match(data.error, /D1/);
});

test('supports Games DB, WhatsApp Phone Members DB, FK protection, and Web-only Match Recording', async () => {
  resetSchemaCacheForTests();
  const env = { DB: createMockD1() };

  // 1. GET /api/state seeds initial sessions, games, phone-keyed members, and 1 match
  const init = await req(env, '/api/state');
  assert.equal(init.status, 200);
  assert.equal(init.data.ok, true);
  assert.equal(init.data.state.sessions.length, 4);
  assert.equal(init.data.state.games.length, 6);
  assert.equal(init.data.state.members.length, 6);
  assert.equal(init.data.state.matches.length, 1);
  assert.equal(init.data.state.matches[0].gameId, 1);
  assert.equal(init.data.state.matches[0].gameName, '卡坦島 Catan');

  // 2. Games DB CRUD (/api/games) + foreign key protection when referenced by matches
  const newGame = await req(env, '/api/games', 'POST', {
    name: '花磚物語 Azul',
    minPlayers: 2,
    maxPlayers: 4,
    scoringRule: 'highest',
    category: '抽象拼放',
  });
  assert.equal(newGame.status, 200);
  assert.equal(newGame.data.game.name, '花磚物語 Azul');

  const updGame = await req(env, '/api/games', 'PUT', {
    id: newGame.data.game.id,
    name: '花磚物語 Azul（經典版）',
  });
  assert.equal(updGame.status, 200);

  // Deleting game #1 (Catan, already referenced by seeded match #1) must fail with 409
  const delProtectedGame = await req(env, '/api/games', 'DELETE', { id: 1 });
  assert.equal(delProtectedGame.status, 409);

  // Deleting unused newGame succeeds
  const delUnusedGame = await req(env, '/api/games', 'DELETE', { id: newGame.data.game.id });
  assert.equal(delUnusedGame.status, 200);

  // 3. Members DB (/api/members & /api/members/sync) keyed by WhatsApp phone number
  const addMember = await req(env, '/api/members', 'POST', {
    phone: '9555 8811',
    name: '阿謙 Him',
  });
  assert.equal(addMember.status, 200);
  assert.equal(addMember.data.member.phone, '85295558811');
  assert.equal(addMember.data.member.name, '阿謙 Him');

  // WhatsApp group sync preserves custom nickname 'Wayne' while adding newly synced group phones
  const syncRes = await req(env, '/api/members/sync', 'POST', {
    members: [
      { phone: '85291234501@s.whatsapp.net', name: '' },
      { phone: '85296667722:3@s.whatsapp.net', name: '嘉欣 Karen' },
    ],
  });
  assert.equal(syncRes.status, 200);
  assert.equal(syncRes.data.syncedCount, 2);
  const wayneAfterSync = syncRes.data.state.members.find((m) => m.phone === '85291234501');
  assert.equal(wayneAfterSync.name, 'Wayne');
  const karenAfterSync = syncRes.data.state.members.find((m) => m.phone === '85296667722');
  assert.equal(karenAfterSync.name, '嘉欣 Karen');

  // Deleting member '85291234501' (Wayne, referenced by seeded match #1) fails with 409
  const delProtectedMember = await req(env, '/api/members', 'DELETE', { phone: '85291234501' });
  assert.equal(delProtectedMember.status, 409);

  // 4. Web-only Match Recording (/api/matches)
  // 4a. Reject requests originating from whatsapp-bot with 403
  const botBlocked = await req(
    env,
    '/api/matches',
    'POST',
    {
      rawDate: '29/12',
      gameId: 2,
      results: [
        { memberPhone: '85291234501', score: 15 },
        { memberPhone: '85291234502', score: 12 },
      ],
    },
    { 'x-source': 'whatsapp-bot' }
  );
  assert.equal(botBlocked.status, 403);

  // 4b. Reject unknown gameId, unknown memberPhone, or duplicate memberPhone
  const badGame = await req(env, '/api/matches', 'POST', {
    rawDate: '29/12',
    gameId: 9999,
    results: [
      { memberPhone: '85291234501', score: 15 },
      { memberPhone: '85291234502', score: 12 },
    ],
  });
  assert.equal(badGame.status, 400);

  const badPhone = await req(env, '/api/matches', 'POST', {
    rawDate: '29/12',
    gameId: 2,
    results: [
      { memberPhone: '85291234501', score: 15 },
      { memberPhone: '85290000000', score: 12 },
    ],
  });
  assert.equal(badPhone.status, 400);

  const dupPhone = await req(env, '/api/matches', 'POST', {
    rawDate: '29/12',
    gameId: 2,
    results: [
      { memberPhone: '85291234501', score: 15 },
      { memberPhone: '+852 9123 4501', score: 12 },
    ],
  });
  assert.equal(dupPhone.status, 400);

  // 4c. Record a lowest-score-wins game (gameId=6: 牛頭王 6 nimmt!) with optional gameNote (expansion/notes)
  const lowWinMatch = await req(env, '/api/matches', 'POST', {
    rawDate: '2026-12-29',
    gameId: 6,
    gameNote: '25 週年紀念版（含特殊牛頭牌）',
    recordedBy: 'KY',
    results: [
      { memberPhone: '85291234502', score: 19 },
      { memberPhone: '85295558811', score: 3 },
      { memberPhone: '85291234501', score: 11 },
    ],
  });
  assert.equal(lowWinMatch.status, 200);
  assert.equal(lowWinMatch.data.match.gameName, '牛頭王 6 nimmt!');
  assert.equal(lowWinMatch.data.match.gameNote, '25 週年紀念版（含特殊牛頭牌）');
  assert.equal(lowWinMatch.data.match.scoringRule, 'lowest');
  assert.equal(lowWinMatch.data.match.results[0].memberPhone, '85295558811');
  assert.equal(lowWinMatch.data.match.results[0].name, '阿謙 Him');
  assert.equal(lowWinMatch.data.match.results[0].score, 3);
  assert.equal(lowWinMatch.data.match.results[0].isWinner, true);
  assert.equal(lowWinMatch.data.match.results[1].isWinner, false);

  // 5. DELETE /api/matches deletes match cleanly
  const delMatch = await req(env, '/api/matches', 'DELETE', { id: lowWinMatch.data.match.id });
  assert.equal(delMatch.status, 200);
  assert.equal(delMatch.data.state.matches.length, 1);

  // 6. Sessions & Venue endpoints continue working with memberPhone
  const createdSession = await req(env, '/api/sessions', 'POST', {
    rawDate: '2027-01-04',
    maxPlayers: 6,
    title: '血染鐘樓',
    host: 'Lara@botc',
    hostPhone: '85291234506',
    hostNote: '19:00',
  });
  assert.equal(createdSession.status, 200);

  const venueUpd = await req(env, '/api/venue', 'PUT', {
    groupName: 'Everbiu BG 約戰交流區',
    location: '旺角好景商業中心 1502 室',
    fee: 'HK$80 / 位',
    hours: '平日 19:00–23:30',
    rules: ['4 人成團', '完局請於網頁版記分'],
  });
  assert.equal(venueUpd.status, 200);
  assert.equal(venueUpd.data.state.venueInfo.location, '旺角好景商業中心 1502 室');
});

test('syncs BGG owned base games via XML API2 (with 202 retry & Cron) and BGG CSV import', async () => {
  resetSchemaCacheForTests();
  const mockXml = `<?xml version="1.0" encoding="utf-8"?>
  <items totalitems="3">
    <item objecttype="thing" objectid="224517" subtype="boardgame">
      <name>Brass: Birmingham</name>
      <yearpublished>2018</yearpublished>
      <thumbnail>https://cf.geekdo-images.com/brass.jpg</thumbnail>
      <stats minplayers="2" maxplayers="4"></stats>
      <status own="1" />
    </item>
    <item objecttype="thing" objectid="999001" subtype="boardgameexpansion">
      <name>Catan: Seafarers</name>
      <status own="1" />
    </item>
    <item objecttype="thing" objectid="342942" subtype="boardgame">
      <name>Ark Nova</name>
      <status own="0" />
    </item>
  </items>`;

  let fetchCalls = 0;
  let capturedUrl = '';
  let capturedAuth = '';
  const fakeBggFetch = async (url, init) => {
    fetchCalls += 1;
    capturedUrl = String(url);
    capturedAuth = init?.headers?.Authorization || '';
    if (fetchCalls === 1) {
      return new Response('<message>Queued</message>', { status: 202 });
    }
    return new Response(mockXml, { status: 200 });
  };

  const env = {
    DB: createMockD1(),
    BGG_USERNAME: 'hkwayne1984',
    BGG_API_TOKEN: 'test-bgg-token-123',
    __BGG_FETCH__: fakeBggFetch,
    __BGG_RETRY_DELAY_MS__: 0,
  };

  // 1. Manual POST /api/games/sync-bgg retries 202 -> 200 and imports ONLY owned base games
  const syncRes = await req(env, '/api/games/sync-bgg', 'POST', {});
  assert.equal(syncRes.status, 200);
  assert.equal(fetchCalls, 2);
  assert.match(capturedUrl, /username=hkwayne1984/);
  assert.match(capturedUrl, /own=1/);
  assert.match(capturedUrl, /excludesubtype=boardgameexpansion/);
  assert.equal(capturedAuth, 'Bearer test-bgg-token-123');
  assert.equal(syncRes.data.syncMeta.totalFetched, 1);
  const brass = syncRes.data.state.games.find((g) => g.bggId === 224517);
  assert.ok(brass);
  assert.equal(brass.name, 'Brass: Birmingham');
  assert.equal(brass.yearPublished, 2018);
  assert.equal(syncRes.data.state.games.some((g) => g.name.includes('Seafarers')), false);
  assert.equal(syncRes.data.state.games.some((g) => g.name === 'Ark Nova'), false);

  // 2. Cloudflare Cron Trigger (scheduled) runs cleanly without duplicating existing bggId
  await worker.scheduled({}, env, null);
  const afterCron = await req(env, '/api/state');
  const brassMatches = afterCron.data.state.games.filter((g) => g.bggId === 224517);
  assert.equal(brassMatches.length, 1);

  // 3. Tokenless BGG CSV import filters owned base games only and ignores expansions / wishlist
  const sampleCsv = [
    'objectname,objectid,own,itemtype,minplayers,maxplayers,yearpublished',
    '"Dune: Imperium",316554,1,standalone,1,4,2020',
    '"Dune: Imperium - Rise of Ix",342031,1,expansion,1,4,2022',
    '"Gloomhaven",174430,0,standalone,1,4,2017',
  ].join('\n');

  const csvRes = await req(env, '/api/games/import-bgg-csv', 'POST', {
    username: 'hkwayne1984',
    csvText: sampleCsv,
  });
  assert.equal(csvRes.status, 200);
  assert.equal(csvRes.data.syncMeta.totalFetched, 1);
  assert.equal(csvRes.data.syncMeta.lastMethod, 'csv');
  assert.ok(csvRes.data.state.games.some((g) => g.bggId === 316554 && g.name === 'Dune: Imperium'));
  assert.equal(csvRes.data.state.games.some((g) => g.bggId === 342031), false);
  assert.equal(csvRes.data.state.games.some((g) => g.bggId === 174430), false);
});
