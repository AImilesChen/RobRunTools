import { LIFETIME, stateId, timerFromOpening } from './server-timer.mjs';

export const INTERVAL = 6 * 3600000;
export const QUICK_INTERVAL = 10 * 60000;
export const LEVELS = ['Low', 'Medium', 'Large'];
export const STALE_AFTER = INTERVAL + 30 * 60000;
export const DIRECTORY_KEY = 'servers:v1:current';
export const PREVIOUS_KEY = 'servers:v1:previous';
export const DIRECTORY_SOURCE = 'https://metaforge.app/';
export const GROUPS = ['eu/first-timers', 'eu/veterans', 'na/first-timers', 'na/veterans'];

export function serverPageUrl(group, page) {
  if (!GROUPS.includes(group) || !Number.isInteger(page) || page < 1 || page > 80) throw Error('Invalid page');
  const [region, type] = group.split('/');
  return 'https://metaforge.app/api/rob-run/servers?' +
    new URLSearchParams({ region, type, sort: 'id', desc: '0', page: String(page) });
}

// Keep only the fields needed for display. Occupancy is a level, never a player count.
export function normalizePage(data, group, page, now, allowEmpty = false) {
  const [area, type] = group.split('/');
  const { region, total, pages, pageSize, servers } = data;
  const observed = region?.fetchedAt;
  if (!GROUPS.includes(group) || area !== region?.id || data.type !== type || region.unavailable !== false ||
      !Number.isSafeInteger(observed) || observed > now + 60000 || now - observed > 3600000 ||
      !Number.isInteger(total) || total < (allowEmpty ? 0 : 1) || total > 2000 ||
      !Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100 ||
      pages !== Math.max(1, Math.ceil(total / pageSize)) || pages > 80 || data.page !== page || page > pages ||
      !Array.isArray(servers) || servers.length !== Math.min(pageSize, total - (page - 1) * pageSize)) {
    throw Error('Invalid, incomplete or outdated page ' + group + ' ' + page);
  }
  const rows = servers.map(({id, name, startTs, occupancy}) => {
    if (!Number.isInteger(id) || id < 1 || id > 999999 || typeof name !== 'string' || !name.trim() ||
        name.length > 96 || !Number.isSafeInteger(startTs) || startTs > observed + 60000 || startTs < observed - LIFETIME - 3600000) {
      throw Error('Invalid State in ' + group);
    }
    return { id, name: name.trim(), start: startTs, observed,
      level: Number.isInteger(occupancy) && LEVELS[occupancy] ? occupancy : null };
  });
  return { group, page, pages, observed, total, rows };
}

export function activeStates(snapshot, now = Date.now()) {
  if (snapshot?.version !== 1 || !Number.isSafeInteger(snapshot.checkedAt) || snapshot.checkedAt > now + 60000 ||
      now - snapshot.checkedAt >= LIFETIME || !Array.isArray(snapshot.rows) || !snapshot.rows.length ||
      snapshot.rows.length > 8000) throw Error('Directory is unavailable');
  const ids = new Set();
  return snapshot.rows.filter(row => {
    if (!['eu','us'].includes(row.region) || typeof row.veteran !== 'boolean' ||
        !Number.isInteger(row.id) || row.id < 1 || row.id > 999999 ||
        typeof row.name !== 'string' || !row.name.trim() || row.name.length > 96 ||
        !Number.isSafeInteger(row.start) || row.start > now + 60000) throw Error('Invalid directory row');
    const key = row.region + row.id;
    if (ids.has(key)) throw Error('Duplicate State');
    ids.add(key);
    return row.start <= now && row.start + LIFETIME > now;
  });
}

export function stateTimer(row, checkedAt) {
  return timerFromOpening(row.start, {
    region: row.region, serverId: stateId(row.id, row.region), veteran: row.veteran,
    source: 'metaforge', checkedAt: row.observed ?? checkedAt,
  });
}

export function matchStates(rows, { region, cohort = 'all', query = '', order = 'newest', filter = 'all', level = 'all', saved = [] }, now) {
  const q = query.trim().toLowerCase();
  const exact = stateId(q, region);
  const matches = rows.filter(row => {
    if (row.region !== region || row.start > now || row.start + LIFETIME <= now) return false;
    if (level !== 'all' && String(row.level) !== level) return false;
    if (cohort !== 'all' && row.veteran !== (cohort === 'veterans')) return false;
    if (filter === 'new' && now - row.start >= INTERVAL) return false;
    if (filter === 'ending' && row.start + LIFETIME - now > 86400000) return false;
    if (filter === 'saved' && !saved.some(s => s.serverId === stateId(row.id, row.region) && Math.abs(s.startAt - row.start) < 60000)) return false;
    if (!q) return true;
    if (/^\d+$/.test(q)) return String(row.id).includes(q) || stateId(row.id, region) === exact;
    return exact ? stateId(row.id, region) === exact : row.name.toLowerCase().includes(q);
  });
  return matches.sort((a,b) => order === 'id' ? a.id-b.id :
    (order === 'ending' ? a.start-b.start : b.start-a.start) || a.id-b.id);
}
