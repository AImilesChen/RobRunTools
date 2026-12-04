export const SAMPLE_INTERVAL = 10 * 60_000;
const HOUR = 6 * SAMPLE_INTERVAL;
const DAY = 24 * HOUR;
export const PLAYER_WINDOWS = {
  '24h': { label: '24 hours', duration: DAY, interval: SAMPLE_INTERVAL },
  '7d': { label: '7 days', duration: 7 * DAY, interval: HOUR },
  '30d': { label: '30 days', duration: 30 * DAY, interval: HOUR },
};

export function startOf(timestamp, interval) {
  return Math.floor(timestamp / interval) * interval;
}

export function playerBuckets(samples, now, window) {
  const { duration, interval } = window;
  const start = now - duration;
  const firstSlot = startOf(start, interval);
  const lastExpected = interval === SAMPLE_INTERVAL ? startOf(now, interval) - interval : startOf(now, interval);
  const groups = new Map();
  for (const row of samples) {
    if (row.checkedAt <= start || row.checkedAt > now) continue;
    const slot = startOf(row.slot, interval);
    const group = groups.get(slot) ?? { sum: 0, samples: 0, checkedAt: row.checkedAt };
    group.sum += row.players;
    group.samples++;
    groups.set(slot, group);
  }

  const buckets = [];
  for (let slot = firstSlot; slot <= lastExpected || groups.has(slot); slot += interval) {
    const group = groups.get(slot);
    buckets.push({
      time: interval === SAMPLE_INTERVAL && group ? group.checkedAt : Math.max(slot, start),
      players: group ? Math.round(group.sum / group.samples) : null,
      samples: group?.samples ?? 0,
    });
  }
  return buckets;
}

export function dailyStats(rows, now, firstSlot) {
  if (firstSlot === null) return [];
  const today = startOf(now, DAY);
  const days = new Map();
  for (const row of rows) {
    const day = startOf(row.slot, DAY);
    const stats = days.get(day) ?? { sum: 0, peak: 0, count: 0 };
    stats.sum += row.players;
    stats.peak = Math.max(stats.peak, row.players);
    stats.count++;
    days.set(day, stats);
  }
  const results = [];
  const oldest = Math.max(startOf(firstSlot, DAY), today - 29 * DAY);
  for (let day = today; day >= oldest; day -= DAY) {
    const data = days.get(day);
    const samples = data?.count ?? 0;
    const expected = DAY / SAMPLE_INTERVAL;
    results.push({
      date: new Date(day).toISOString().slice(0, 10),
      peak: data?.peak ?? null,
      average: data ? Math.round(data.sum / samples) : null,
      samples,
      expected,
      state: day === today ? 'in progress' : samples < expected * 0.9 ? 'partial' : 'complete',
    });
  }
  return results;
}
