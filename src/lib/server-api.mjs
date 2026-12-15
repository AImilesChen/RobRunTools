import { LIFETIME, stateId, timerFromOpening } from './server-timer.mjs';
import { fetchSteamPlayerObservation, STEAM_PLAYER_REFRESH_MS } from './steam-player-observation.mjs';
import { activeStates, DIRECTORY_KEY, PREVIOUS_KEY, DIRECTORY_SOURCE, STALE_AFTER, stateTimer } from './server-directory.mjs';

const memory = new Map(), pending = new Map();
const json = (data, status = 200, maxAge = 60) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': status === 200 ? `public, max-age=${maxAge}` : 'no-store', 'X-Content-Type-Options': 'nosniff' } });
const secondsUntil = until => Math.max(0, Math.floor((until - Date.now()) / 1000));

export async function readDirectory(env, now = Date.now()) {
  const kv = env?.SERVER_LIST, db = env?.SERVER_DB;
  const sources = [
    async () => {
      if (!env?.SERVER_DIRECTORY) return null;
      const response = await env.SERVER_DIRECTORY.fetch('https://directory.internal/list', {
        signal: AbortSignal.timeout(4500),
      });
      return response.ok ? response.text() : null;
    },
    () => kv?.get(DIRECTORY_KEY),
    () => db?.prepare('SELECT payload FROM directory_snapshots WHERE published=1 ORDER BY slot DESC LIMIT 1').first('payload'),
    () => kv?.get(PREVIOUS_KEY),
  ];
  for (const read of sources) {
    try {
      const body = await read();
      if (!body) continue;
      const snapshot = JSON.parse(body);
      const rows = activeStates(snapshot, now);
      if (rows.length) return {
        version: 1, checkedAt: snapshot.checkedAt, quickAt:snapshot.quickAt??null, rows,
        delayed: now - snapshot.checkedAt > STALE_AFTER,
        source: 'MetaForge', sourceUrl: DIRECTORY_SOURCE,
      };
    } catch { /* A missing, unreadable or expired generation must not hide the backup. */ }
  }
  return null;
}

export async function lookup(id, fetcher) {
  const response = await fetcher('https://robrunstatus.com/api/server-estimate?id=' + encodeURIComponent(id), {
    headers: { Accept: 'application/json', 'User-Agent': 'ROB RUN Companion (https://robrun.win/)' },
    signal: AbortSignal.timeout(6000),
  });
  if (!response.ok) throw Error('Lookup unavailable');
  const value = await response.json();
  if (value.id != null && stateId(value.id) !== id) throw Error('Mismatched State ID');
  if (value.known === false || value.raided === true) return { known: false, serverId: id };
  const startAt = value.opened_ms ?? value.opened * 1000;
  const checkedAt = Date.now();
  if (value.known !== true || value.id == null || !Number.isSafeInteger(startAt) || startAt < 1735689600000 || startAt > checkedAt) {
    throw Error('Invalid opening time');
  }
  const timer = timerFromOpening(startAt);
  if (timer.wipeAt <= checkedAt) return { known: false, serverId: id };
  return {
    known: true,
    row: { serverId: id, region: id.startsWith('US') ? 'us' : 'eu', ...timer, source: 'status', checkedAt },
    source: 'ROB RUN Status', sourceUrl: 'https://robrunstatus.com/data',
  };
}

export async function handleServerApi(request, options = {}) {
  const url = new URL(request.url);
  const action = url.pathname.split('/').filter(Boolean).at(-1);
  if (request.method !== 'GET') return json({ error: 'Use GET.' }, 405);
  if (action === 'list') {
    const list = await readDirectory(options.env);
    if (!list) return json({ error: 'State list unavailable. Try an ID or enter Lifetime.' }, 503);
    const earliestEnd = list.rows.reduce((end,r) => Math.min(end, r.start + LIFETIME), Infinity);
    return json(list, 200, Math.min(60, secondsUntil(earliestEnd)));
  }
  if (!['overview', 'lookup', 'history'].includes(action)) return json({ error: 'Unknown endpoint.' }, 404);
  const id = action !== 'overview' ? stateId(url.searchParams.get('id'), url.searchParams.get('region')) : null;
  if (action !== 'overview' && !id) return json({ error: 'Enter an EU or US State ID, such as EU-0 6288.' }, 400);
  const service=options.env?.SERVER_DIRECTORY;
  const directoryRequest=async route=>{
    const response=await service.fetch('https://directory.internal/'+route+'?id='+encodeURIComponent(id),{
      signal:AbortSignal.timeout(12000)
    });
    if (!response.ok) throw Error('Directory service unavailable');
    return response.json();
  };
  if (action==='history') {
    try { return json(await directoryRequest('history')); }
    catch { return json({error:'State history unavailable.'},503); }
  }
  if (id && options.env) {
    const list = await readDirectory(options.env);
    const found = list?.rows.find(row => stateId(row.id, row.region) === id);
    if (found) {
      const row = stateTimer(found, list.checkedAt);
      return json({ known: true, row, source: list.source, sourceUrl: list.sourceUrl, delayed: list.delayed },
        200, Math.min(60, secondsUntil(row.wipeAt)));
    }
  }
  const key = id || action;
  const fetcher = options.fetcher || fetch;
  const cached = !options.fetcher && memory.get(key);
  const respond = entry => json(entry.data, 200, Math.min(60, secondsUntil(entry.until)));
  if (cached && cached.until > Date.now()) return respond(cached);
  let run = !options.fetcher && pending.get(key);
  if (!run) {
    run = (async () => {
      let data;
      if (!id) data = await fetchSteamPlayerObservation(fetcher);
      else if (service) data = await directoryRequest('resolve');
      else data = await lookup(id, fetcher);
      const until = id ? Math.min(Date.now() + (data.known ? 300000 : 60000), data.row?.wipeAt ?? Infinity)
                       : data.checkedAt + STEAM_PLAYER_REFRESH_MS;
      const entry = { data, until };
      if (!options.fetcher) {
        if (memory.size >= 200) memory.delete(memory.keys().next().value);
        memory.set(key, entry);
      }
      return entry;
    })();
    if (!options.fetcher) pending.set(key, run);
  }
  try {
    return respond(await run);
  } catch {
    return json({ error: id ? 'State lookup unavailable. Use your in-game Lifetime.' : 'Steam count unavailable.' }, 503);
  } finally {
    if (pending.get(key) === run) pending.delete(key);
  }
}
