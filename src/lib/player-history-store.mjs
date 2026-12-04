import { SAMPLE_INTERVAL, PLAYER_WINDOWS, dailyStats, playerBuckets, startOf } from './player-history.mjs';
import { fetchSteamPlayerObservation } from './steam-player-observation.mjs';

export async function recordPlayerSample(db, scheduledAt, options = {}) {
  const now = options.now ?? Date.now;
  const slot = startOf(scheduledAt, SAMPLE_INTERVAL);
  // A late invocation cannot be assigned to a past observation slot.
  if (startOf(now(), SAMPLE_INTERVAL) !== slot) return false;
  const observation = await fetchSteamPlayerObservation(options.fetcher, now);
  if (startOf(observation.checkedAt, SAMPLE_INTERVAL) !== slot) return false;
  const result = await db.prepare(`
    INSERT INTO player_samples (slot, observed_at, players)
    VALUES (?, ?, ?) ON CONFLICT (slot) DO NOTHING
  `).bind(slot, observation.checkedAt, observation.players).run();
  return result.meta.changes === 1;
}

const asObservation = row => row ? { players: row.players, checkedAt: row.checkedAt } : null;

export async function readPlayerHistory(db, key, now = Date.now()) {
  const window = PLAYER_WINDOWS[key];
  const lowerBound = startOf(now - PLAYER_WINDOWS['30d'].duration, SAMPLE_INTERVAL);
  const [recent, first, peak] = await db.batch([
    db.prepare(`SELECT slot, observed_at AS checkedAt, players FROM player_samples
      WHERE slot >= ? AND observed_at <= ? ORDER BY slot`).bind(lowerBound, now),
    db.prepare('SELECT slot FROM player_samples ORDER BY slot LIMIT 1'),
    db.prepare(`SELECT players, observed_at AS checkedAt FROM player_samples
      WHERE observed_at <= ? ORDER BY players DESC, slot ASC LIMIT 1`).bind(now),
  ]);
  const samples = recent.results;
  const trackingSince = first.results[0]?.slot ?? null;
  const peak24h = samples.filter(row => row.checkedAt > now - PLAYER_WINDOWS['24h'].duration)
    .reduce((best, row) => !best || row.players > best.players ? row : best, null);

  return {
    window: key,
    generatedAt: now,
    trackingSince,
    latest: asObservation(samples.at(-1)),
    peak24h: asObservation(peak24h),
    peakRecorded: asObservation(peak.results[0]),
    buckets: playerBuckets(samples, now, window),
    days: dailyStats(samples, now, trackingSince),
  };
}

export async function handlePlayerHistory(request, db) {
  const send = (body, status = 200) => Response.json(body, {
    status,
    headers: { 'Cache-Control': status === 200 ? 'public, max-age=120' : 'no-store' },
  });
  if (request.method !== 'GET') return send({ error: 'Use GET.' }, 405);
  const window = new URL(request.url).searchParams.get('range') ?? '24h';
  if (!Object.hasOwn(PLAYER_WINDOWS, window)) return send({ error: 'Use 24h, 7d or 30d.' }, 400);
  if (!db) return send({ error: 'History storage is not connected.' }, 503);

  try {
    return send(await readPlayerHistory(db, window));
  } catch {
    return send({ error: 'History is temporarily unavailable.' }, 503);
  }
}
