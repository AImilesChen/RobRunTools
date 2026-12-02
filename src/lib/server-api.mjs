import { stateId, timerFromOpening } from './server-timer.mjs';
import { STEAM_PLAYER_MAX_AGE_MS, STEAM_PLAYER_REFRESH_MS } from './steam-player-observation.mjs';
export const LIST_SOURCE = 'https://robruntracker.com/serveurs.json';
const memory = new Map(), pending = new Map();
const json = (data, status = 200, maxAge = 60) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': status === 200 ? `public, max-age=${maxAge}` : 'no-store', 'X-Content-Type-Options': 'nosniff' } });
const secondsUntil = until => Math.max(0, Math.floor((until - Date.now()) / 1000));
export function normalizeList(data, fetchedAt = Date.now()) {
  if (!data || !Number.isFinite(data.now ?? data.maintenant) || !data.regions || typeof data.regions !== 'object') throw Error('Invalid server list');
  const rows = [];
  for (const [key, region] of Object.entries(data.regions)) {
    if (!['eu-0', 'us-0'].includes(key) || !region) continue;
    const records = region.servers ?? region.serveurs;
    const updated = region.updated ?? region.vu;
    if (!Array.isArray(records) || !Number.isFinite(updated)) continue;
    const checkedAt = Math.round(updated * 1000);
    if (checkedAt > fetchedAt + 300000 || checkedAt < 1735689600000) continue;
    const regionId = key === 'eu-0' ? 'eu' : 'us';
    for (const row of records.slice(0, 2000)) {
      const opened = row?.opened ?? row?.cree;
      if (!row || !Number.isInteger(row.id) || row.id < 1 || row.id > 999999 || !Number.isFinite(opened)) continue;
      const startAt = Math.round(opened * 1000);
      if (startAt > fetchedAt + 300000 || startAt < 1735689600000) continue;
      rows.push({ serverId: stateId(row.id, regionId), region: regionId, population: Number.isInteger(row.pop) && row.pop >= 0 && row.pop < 10000000 ? row.pop : null, ...timerFromOpening(startAt), checkedAt, source: 'tracker' });
    }
  }
  if (!rows.length) throw Error('Server list has no valid records');
  const unique = [...new Map(rows.map(row => [row.serverId, row])).values()].sort((a, b) => b.startAt - a.startAt);
  return { rows: unique, checkedAt: Math.min(...unique.map(r => r.checkedAt)), fetchedAt, source: 'ROB RUN Tracker', sourceUrl: 'https://robruntracker.com/', populationLabel: 'Server population reported by the source, not Steam concurrent players.' };
}
async function upstream(url, fetcher, timeout = 12000) {
  const response = await fetcher(url, { headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(timeout) });
  if (!response.ok) throw Error('Source unavailable');
  return response.json();
}
export async function handleServerApi(request, options = {}) {
  const url = new URL(request.url), action = url.pathname.split('/').filter(Boolean).at(-1), fetcher = options.fetcher || fetch;
  if (request.method !== 'GET') return json({ error: 'Use GET.' }, 405);
  if (!['list', 'overview', 'lookup'].includes(action)) return json({ error: 'Unknown endpoint.' }, 404);
  const id = action === 'lookup' ? stateId(url.searchParams.get('id'), url.searchParams.get('region')) : null;
  if (action === 'lookup' && !id) return json({ error: 'Enter an EU or US State ID, such as EU-0 6288.' }, 400);
  const key = action + (id || ''), now = Date.now();
  const cached = options.fetcher ? null : memory.get(key);
  if (cached?.until > now) return json(cached.data, 200, action === 'overview' ? secondsUntil(cached.until) : 60);
  if (!options.fetcher && pending.has(key)) return (await pending.get(key)).clone();
  const run = (async () => {
    try {
      let data;
      if (action === 'list') data = normalizeList(await upstream(LIST_SOURCE, fetcher), now);
      else if (action === 'overview') {
        data = await Promise.any([
          (async () => {
            const value = await upstream('https://api.steampowered.com/ISteamUserStats/GetNumberOfCurrentPlayers/v1/?appid=4262460', fetcher, 4000), count = value?.response?.player_count;
            if (value?.response?.result !== 1 || !Number.isInteger(count) || count < 0) throw Error('Invalid Steam response');
            return { players: count, checkedAt: Date.now(), source: 'Steam Web API', sourceUrl: 'https://store.steampowered.com/app/4262460/ROB_RUN/' };
          })(),
          (async () => {
            const value = await upstream('https://robrunstatus.com/api/status.json', fetcher, 8000), timestamp = Date.parse(value.ts);
            if (!Number.isInteger(value.players) || value.players < 0 || !Number.isFinite(timestamp) || timestamp > Date.now() + STEAM_PLAYER_REFRESH_MS || Date.now() - timestamp > STEAM_PLAYER_MAX_AGE_MS || value.stale === true) throw Error('Steam reference is unavailable or stale');
            return { players: value.players, checkedAt: timestamp, source: 'Steam via ROB RUN Status', sourceUrl: 'https://robrunstatus.com/data' };
          })(),
        ]);
      } else {
        const value = await upstream('https://robrunstatus.com/api/server-estimate?id=' + encodeURIComponent(id), fetcher);
        if (value.known !== true) return json({ known: false, serverId: id });
        const startAt = Number(value.opened_ms ?? value.opened * 1000);
        if (!Number.isFinite(startAt) || startAt < 1735689600000 || startAt > now + 300000) throw Error('Invalid opening time');
        data = { known: true, row: { serverId: id, region: id.startsWith('US') ? 'us' : 'eu', population: null, ...timerFromOpening(startAt), source: 'status', checkedAt: Date.now() }, source: 'ROB RUN Status', sourceUrl: 'https://robrunstatus.com/data' };
      }
      const until = action === 'overview' ? Date.now() + STEAM_PLAYER_REFRESH_MS : now + 300_000;
      if (!options.fetcher) {
        if (memory.size > 200) memory.delete(memory.keys().next().value);
        memory.set(key, { data, until });
      }
      return json(data, 200, action === 'overview' ? secondsUntil(until) : 60);
    } catch {
      return json({ error: 'The public source could not be checked. Retry, or use the Lifetime from your game.' }, 503);
    } finally { pending.delete(key); }
  })();
  // Clone responses for concurrent callers; a Response body may only be consumed once.
  if (!options.fetcher) { pending.set(key, run.then(r => r.clone())); }
  return run;
}
