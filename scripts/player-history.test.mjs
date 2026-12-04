import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { SAMPLE_INTERVAL, PLAYER_WINDOWS, playerBuckets, startOf } from '../src/lib/player-history.mjs';
import { handlePlayerHistory, recordPlayerSample, readPlayerHistory } from '../src/lib/player-history-store.mjs';

const schema = readFileSync(new URL('../cloudflare/player-count/migrations/0001_player_samples.sql', import.meta.url), 'utf8');
const end = Date.UTC(2026, 11, 3, 20, 40, 23);

export function testBinding() {
  const db = new DatabaseSync(':memory:');
  db.exec(schema);
  function prepare(sql, bindings = []) {
    return {
      bind: (...next) => prepare(sql, next),
      all: () => ({ results: db.prepare(sql).all(...bindings) }),
      run: () => ({ meta: db.prepare(sql).run(...bindings) }),
    };
  }
  return { prepare, batch: async statements => statements.map(statement => statement.all()) };
}

test('collector uses Steam directly, deduplicates slots and leaves failures as gaps', async () => {
  const db = testBinding();
  const now = () => end;
  const request = (count, result = 1) => async url => {
    assert.equal(new URL(url).searchParams.get('appid'), '4262460');
    return Response.json({ response: { player_count: count, result } });
  };
  assert.equal(await recordPlayerSample(db, end, { now, fetcher: request(0) }), true);
  assert.equal(await recordPlayerSample(db, end, { now, fetcher: request(123) }), false);
  assert.equal(await recordPlayerSample(db, end - SAMPLE_INTERVAL, { now, fetcher: request(123) }), false);
  await assert.rejects(recordPlayerSample(db, end + SAMPLE_INTERVAL, {
    now: () => end + SAMPLE_INTERVAL, fetcher: request(123, 0),
  }));
  const data = await readPlayerHistory(db, '24h', end + 3 * SAMPLE_INTERVAL);
  assert.equal(data.latest.players, 0);
  assert.equal(data.peak24h.players, 0);
  assert.equal(data.days[0].samples, 1);
  assert.equal(data.days[0].state, 'in progress');
  assert.equal(data.buckets.filter(point => point.players !== null).length, 1);
  assert.equal(data.buckets.at(-1).players, null);
});

test('UTC, rolling cutoffs, hourly means and recorded peaks remain distinct', async () => {
  const db = testBinding();
  const slot = startOf(end, SAMPLE_INTERVAL);
  for (const [time, players] of [[slot - 60 * 60_000, 200], [slot - 50 * 60_000, 300], [slot - 40 * 60_000, 400], [slot - 2 * PLAYER_WINDOWS['30d'].duration, 500]]) {
    await db.prepare('INSERT INTO player_samples VALUES (?, ?, ?)').bind(time, time, players).run();
  }
  const data = await readPlayerHistory(db, '7d', end);
  assert.equal(data.peak24h.players, 400);
  assert.equal(data.peakRecorded.players, 500);
  assert.equal(data.buckets.find(point => point.samples === 2).players, 250);
  assert.equal(data.days[0].average, 300);
  assert.equal(data.days[1].state, 'partial');
  assert.equal(data.days[1].average, null);
  const cutoff = end - PLAYER_WINDOWS['24h'].duration;
  assert.ok(playerBuckets([{ slot: startOf(cutoff, SAMPLE_INTERVAL), checkedAt: cutoff, players: 20 }], end, PLAYER_WINDOWS['24h'])
    .every(point => point.players === null));
});

test('history endpoint validates windows, distinguishes empty data and unbound storage', async () => {
  const db = testBinding();
  const request = (range, method) => new Request('http://localhost/api/player-count/history?range=' + range, { method });
  assert.equal((await handlePlayerHistory(request('other'), db)).status, 400);
  assert.equal((await handlePlayerHistory(request('24h', 'POST'), db)).status, 405);
  assert.equal((await handlePlayerHistory(request('24h'))).status, 503);
  const result = await handlePlayerHistory(request('30d'), db);
  assert.equal(result.status, 200);
  const data = await result.json();
  assert.equal(data.trackingSince, null);
  assert.equal(data.peakRecorded, null);
  assert.equal(data.days.length, 0);
});
