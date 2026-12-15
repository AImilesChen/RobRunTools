import { GROUPS, INTERVAL, DIRECTORY_KEY, PREVIOUS_KEY, normalizePage, serverPageUrl, activeStates } from '../../src/lib/server-directory.mjs';
import { DAY, LIFETIME } from '../../src/lib/server-timer.mjs';

const BATCH = 5;
const MINUTE = 60000;
const sql = (db, query, ...args) => db.prepare(query).bind(...args);

async function readPage(group, page, fetcher, now) {
  const response = await fetcher(serverPageUrl(group, page), {
    headers: { Accept: 'application/json', 'User-Agent': 'ROB RUN Companion (https://robrun.win/)' },
    redirect: 'manual', signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) {
    const error = new Error('Server directory HTTP ' + response.status);
    const wait = response.headers.get('retry-after');
    if (wait || response.status === 429) {
      const delay = wait && /^\d+$/.test(wait) ? Number(wait) * 1000 : Date.parse(wait) - now;
      error.resume = now + Math.max(MINUTE, delay || 2 * MINUTE);
    }
    throw error;
  }
  const raw = await response.json();
  if (Number.isInteger(raw?.pages) && page > raw.pages) {
    const error = new Error('Page count decreased for ' + group);
    error.restartGroup = group;
    throw error;
  }
  return normalizePage(raw, group, page, now);
}

function pendingPages(staged) {
  const tasks = [];
  for (const group of GROUPS) {
    const parts = staged.filter(p => p.cohort === group);
    const count = parts[0]?.pages ?? 1;
    for (let page = 1; page <= count; page++) {
      if (!parts.some(p => p.page === page)) tasks.push([group, page]);
    }
  }
  return tasks.slice(0, BATCH);
}

async function assemble(db, slot, now, previous) {
  const {results} = await sql(db, 'SELECT * FROM directory_pages WHERE slot=? ORDER BY cohort,page', slot).all();
  const states = new Map();
  let checkedAt = now;
  for (const group of GROUPS) {
    const parts = results.filter(p => p.cohort === group);
    const [first] = parts;
    const [area, type] = group.split('/');
    const region = area === 'na' ? 'us' : 'eu';
    const ids = new Set();
    let invalid = !first || first.pages !== parts.length;
    for (const part of parts) {
      if (part.total !== first.total || part.pages !== first.pages || now - part.observed > 3600000) invalid = true;
      checkedAt = Math.min(checkedAt, part.observed);
      for (const r of JSON.parse(part.records)) {
        if (ids.has(r.id)) invalid = true;
        ids.add(r.id);
        if (r.start + LIFETIME <= now) continue;
        const key = region + r.id;
        if (states.has(key)) invalid = true;
        states.set(key, {...r, region, veteran: type === 'veterans'});
      }
    }
    if (invalid || ids.size !== first.total) {
      await sql(db, 'DELETE FROM directory_pages WHERE slot=? AND cohort=?', slot, group).run();
      throw Error('Incomplete or shifted pages, retrying ' + group);
    }
  }
  const rows = Array.from(states.values());
  if (!rows.length) throw Error('Empty directory');
  if (previous) {
    const prior = JSON.parse(previous.payload);
    const remaining = prior.rows.filter(r => r.start + LIFETIME > now).length;
    if (checkedAt <= prior.checkedAt || rows.length < remaining * 0.6) {
      await sql(db, 'DELETE FROM directory_pages WHERE slot=?', slot).run();
      throw Error('Stale or unexpectedly small directory');
    }
  }
  const snapshot = {version:1, checkedAt, syncedAt:now, rows};
  activeStates(snapshot, now);
  return {checkedAt, payload: JSON.stringify(snapshot)};
}

// An older build may already have published this window without population fields.
// JSON null is an observed unknown and must not repeatedly trigger a backfill.
export function legacyPopulationSlot(sql) {
  const last=sql(`SELECT slot,json_type(payload,'$.rows[0].level') AS field
    FROM directory_snapshots WHERE published=1 ORDER BY slot DESC LIMIT 1`)[0];
  return last && last.field==null ? last.slot : null;
}

// Each minute handles a bounded chunk. Only a validated, complete generation can become current.
export async function syncTick(env, scheduledTime, {now = Date.now(), fetcher = fetch} = {}) {
  const {SERVER_DB: db, SERVER_LIST: kv} = env;
  if (!db || !kv) throw Error('Missing directory bindings');
  const windowStart = Math.floor(scheduledTime / INTERVAL) * INTERVAL;
  if (now < windowStart || now >= windowStart + INTERVAL) return 'late';
  // Reserve one adjacent staging key. Leave the published generation intact for rollback.
  const slot = env.legacySlot === windowStart ? windowStart + 1 : windowStart;
  const latest = await sql(db, 'SELECT slot,published FROM directory_snapshots WHERE slot>=? ORDER BY slot DESC LIMIT 1', slot).first();
  if (latest && (latest.slot > slot || latest.published)) return 'complete';
  const lock = await sql(db, `INSERT INTO directory_control(singleton,next_attempt) VALUES(1,?)
    ON CONFLICT(singleton) DO UPDATE SET next_attempt=excluded.next_attempt WHERE next_attempt<=?`, now + 30000, now).run();
  if (!lock.meta.changes) return 'waiting';
  if (!latest) {
    const {results} = await sql(db, 'SELECT cohort,page,pages,total FROM directory_pages WHERE slot=?',slot).all();
    if (!results.length) {
      await sql(db, 'DELETE FROM directory_pages WHERE slot<?',slot).run();
    }
    const tasks = pendingPages(results);
    if (tasks.length) {
      const fetched = await Promise.allSettled(tasks.map(([group,page]) => readPage(group,page,fetcher,now)));
      const writes = [];
      const restart = new Set();
      let failure, resume = 0;
      for (const result of fetched) {
        if (result.status === 'rejected') {
          failure = result.reason;
          if (failure.restartGroup) restart.add(failure.restartGroup);
          resume = Math.max(resume, failure.resume || 0);
          continue;
        }
        const p = result.value;
        const first = results.find(row => row.cohort === p.group);
        if (first && (p.pages !== first.pages || p.total !== first.total)) restart.add(p.group);
        writes.push(sql(db, 'INSERT OR IGNORE INTO directory_pages VALUES(?,?,?,?,?,?,?)',
          slot, p.group, p.page, p.pages, p.total, p.observed, JSON.stringify(p.rows)));
      }
      // Restart only the shifted cohort, including any partial pages in this batch.
      for (const group of restart) {
        writes.push(sql(db, 'DELETE FROM directory_pages WHERE slot=? AND cohort=?',slot,group));
        failure ??= Error('Page boundaries moved for ' + group);
      }
      if (resume) writes.push(sql(db, 'UPDATE directory_control SET next_attempt=? WHERE singleton=?',resume,1));
      if (writes.length) await db.batch(writes);
      if (failure) throw failure;
      return 'collecting';
    }
  }
  const previous = await sql(db, 'SELECT payload FROM directory_snapshots WHERE published=1 AND slot<? ORDER BY slot DESC LIMIT 1',slot).first();
  // Persist the candidate first. A failed KV put retries without refetching the source.
  let payload;
  if (latest) {
    payload = (await sql(db, 'SELECT payload FROM directory_snapshots WHERE slot=?',slot).first()).payload;
  } else {
    const candidate = await assemble(db, slot, now, previous);
    payload = candidate.payload;
    await sql(db, 'INSERT INTO directory_snapshots(slot,observed,payload) VALUES(?,?,?)',slot,candidate.checkedAt,payload).run();
  }
  if (previous) await kv.put(PREVIOUS_KEY, previous.payload);
  await kv.put(DIRECTORY_KEY, payload);
  await db.batch([
    sql(db, 'UPDATE directory_snapshots SET published=1 WHERE slot=?',slot),
    sql(db, 'DELETE FROM directory_pages WHERE slot<=?',slot),
    sql(db, 'DELETE FROM directory_snapshots WHERE slot<?',slot-30*DAY),
  ]);
  return 'published';
}

export default {
  async scheduled(event, env) {
    const result = await syncTick(env, event.scheduledTime);
    if (result === 'published') console.log('Directory snapshot published');
  },
};
