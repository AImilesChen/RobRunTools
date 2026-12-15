import { DAY, LIFETIME, stateId } from '../../src/lib/server-timer.mjs';
import { GROUPS, normalizePage, serverPageUrl, stateTimer, QUICK_INTERVAL, STALE_AFTER } from '../../src/lib/server-directory.mjs';
import { lookup } from '../../src/lib/server-api.mjs';

const minute = 60000;
const groupRegion = group => group.startsWith('na/') ? 'us' : 'eu';
const codeFor = row => stateId(row.id,row.region);
const isActive = (row, now) => row.start <= now && row.start + LIFETIME > now;

export async function recentPage(group, now, fetcher, id) {
  const url = new URL(serverPageUrl(group,1));
  url.searchParams.set('sort','age');
  if (id) url.searchParams.set('q', String(id));
  const response = await fetcher(url.href,{
    headers:{Accept:'application/json','User-Agent':'ROB RUN Companion (https://robrun.win/)'},
    redirect:'manual',signal:AbortSignal.timeout(5000),
  });
  if (!response.ok) throw Error('Directory HTTP ' + response.status);
  const data = await response.json();
  const page = normalizePage(data, group, 1, now, Boolean(id));
  const region = groupRegion(group);
  const veteran = group.endsWith('/veterans');
  const rows = page.rows.filter(r => (!id || r.id === id) && isActive(r,now))
    .map(r => ({...r,region,veteran}));
  if (new Set(rows.map(r=>r.id)).size !== rows.length) throw Error('Duplicate State');
  for (const entry of (Array.isArray(data.region.closed) ? data.region.closed : []).slice(0,100)) {
    const {id:number,name,startTs:start,lastSeen} = entry || {};
    if ((id && number !== id) || !Number.isInteger(number) || number<1 || number>999999 ||
        typeof name !== 'string' || !name.trim() || name.length > 96 ||
        !Number.isSafeInteger(start) || !Number.isSafeInteger(lastSeen) || lastSeen < start ||
        start < now-37*DAY ||
        lastSeen > page.observed + minute || lastSeen < now - 30*DAY) continue;
    rows.push({region,veteran,id:number,name:name.trim(),start,lastSeen,observed:page.observed});
  }
  return {rows, observed:page.observed};
}

export function recordRows(sql, rows) {
  if (!rows.length) return;
  const json = JSON.stringify(rows);
  sql(`INSERT INTO state_runs(region,id,start,name,veteran,observed,level,lastSeen)
    SELECT value->>'region',value->>'id',value->>'start',value->>'name',value->>'veteran',
           value->>'observed',value->>'level',value->>'lastSeen' FROM json_each(?) WHERE 1
    ON CONFLICT(region,id,start) DO UPDATE SET observed=excluded.observed,level=excluded.level,
      name=excluded.name,veteran=excluded.veteran,lastSeen=excluded.lastSeen
    WHERE state_runs.lastSeen IS NULL AND
      (excluded.lastSeen IS NOT NULL OR excluded.observed>state_runs.observed)`,json);
  sql(`INSERT OR IGNORE INTO state_levels(region,id,start,observed,level)
    SELECT value->>'region',value->>'id',value->>'start',value->>'observed',value->>'level'
    FROM json_each(?) WHERE (value->>'level') IS NOT NULL`,json);
}

export function pruneHistory(sql,now) {
  sql('DELETE FROM state_runs WHERE coalesce(lastSeen,observed) < ?',now-30*DAY);
  sql('DELETE FROM state_levels WHERE observed < ?',now-30*DAY);
  sql('DELETE FROM directory_events WHERE stamp < ?',now-7*DAY);
  sql('DELETE FROM directory_misses WHERE stamp < ?',now-7*DAY);
}

export function historyFor(sql, code) {
  const region=code.slice(0,2).toLowerCase(), id=Number(code.split(' ')[1]);
  const runs=sql(`SELECT * FROM state_runs WHERE region=? AND id=? ORDER BY start DESC LIMIT 8`,region,id)
    .map(r=>({...r,veteran:Boolean(r.veteran)}));
  const levels=sql(`SELECT start,observed,level FROM state_levels WHERE region=? AND id=?
    ORDER BY start DESC, observed DESC LIMIT 48`,region,id);
  return {serverId:code,runs,levels};
}

export function mergeRecent(sql, base, now) {
  const states=new Map(base.rows.map(row=>[codeFor(row),row]));
  const updates=sql(`SELECT * FROM state_runs WHERE (observed>=? OR lastSeen IS NOT NULL)
    AND start>? ORDER BY start`,base.checkedAt,now-LIFETIME);
  for (const update of updates) {
    const key=codeFor(update), old=states.get(key);
    if (update.lastSeen != null) {
      if (old?.start===update.start) states.delete(key);
    } else if (isActive(update,now) && (!old || update.start>old.start ||
        (old.start===update.start && update.observed>=(old.observed??0)))) {
      states.set(key,{...update,veteran:Boolean(update.veteran)});
    }
  }
  return [...states.values()].filter(row=>isActive(row,now));
}

// Reserve capacity for two full batches and one opening check in a rolling minute.
export function limitedFetch(sql,kind,fetcher=fetch,clock=Date.now) {
  return async (url,options) => {
    const now=clock(), bucket=kind==='backup'?'backup':'requests';
    const limits=JSON.parse(sql("SELECT value FROM directory_limits WHERE kind=?",bucket)[0]?.value ?? '{}');
    const recent=(limits.calls||[]).filter(c=>now-c.time<minute);
    const key=kind==='search'?'search':'sync';
    if (limits.resume>now || recent.length>=(kind==='backup'?6:20) ||
        (key==='search' && recent.filter(c=>c.key===key).length>=6)) throw Error('Request limit');
    recent.push({time:now,key});
    sql("INSERT OR REPLACE INTO directory_limits VALUES (?,?)",bucket,JSON.stringify({calls:recent}));
    const response=await fetcher(url,options);
    const wait=response.headers.get('Retry-After');
    if (response.status===429 || (!response.ok && wait)) {
      const state=JSON.parse(sql("SELECT value FROM directory_limits WHERE kind=?",bucket)[0].value);
      const delay=wait && /^\d+$/.test(wait) ? Number(wait)*1000 : Date.parse(wait)-now;
      state.resume=Math.max(state.resume||0,now+Math.max(minute,delay||2*minute));
      sql("UPDATE directory_limits SET value=? WHERE kind=?",JSON.stringify(state),bucket);
    }
    return response;
  };
}

export async function checkOpenings(sql,now,fetcher) {
  const results=await Promise.allSettled(GROUPS.map(group=>recentPage(group,now,fetcher)));
  const failure=results.find(r=>r.status==='rejected');
  if (failure) throw failure.reason;
  const pages=results.map(r=>r.value);
  const rows=pages.flatMap(p=>p.rows);
  const active=rows.filter(row=>row.lastSeen==null);
  if (new Set(active.map(codeFor)).size!==active.length || active.some(a=>
    rows.some(r=>r.lastSeen!=null && codeFor(r)===codeFor(a) && r.start===a.start))) throw Error('Conflicting groups');
  recordRows(sql,rows);
  return Math.min(...pages.map(p=>p.observed));
}

export function archivedRun(sql,code,now) {
  return historyFor(sql,code).runs.find(r=>r.lastSeen!=null || r.start+LIFETIME<=now);
}

export async function resolveMissing(sql, code, now, fetcher, fallback=lookup) {
  const region=code.slice(0,2).toLowerCase(), id=Number(code.split(' ')[1]);
  const groups=GROUPS.filter(g=>groupRegion(g)===region);
  const pages=await Promise.allSettled(groups.map(g=>recentPage(g,now,fetcher,id)));
  const rows=pages.flatMap(r=>r.status==='fulfilled'?r.value.rows:[]);
  const current=rows.filter(r=>r.lastSeen==null);
  if (current.length>1 || (current.length && rows.some(r=>r.lastSeen!=null && r.start===current[0].start))) throw Error('Conflicting groups');
  recordRows(sql,rows);
  const active=current[0];
  if (active) return {known:true,row:stateTimer(active,active.observed),source:'MetaForge',sourceUrl:'https://metaforge.app/'};
  const ended=archivedRun(sql,code,now);
  const incomplete=pages.some(p=>p.status==='rejected');
  if (ended && !incomplete && ended.lastSeen!=null) return {known:false,serverId:code,ended,partial:false};
  let unavailable=false;
  try {
    const result=await fallback(code,limitedFetch(sql,'backup'));
    if (result.known && (!ended || result.row.startAt>ended.start)) return result;
  } catch { unavailable=true; }
  const partial=unavailable || incomplete;
  if (ended) return {known:false,serverId:code,ended,partial};
  if (partial) throw pages.find(p=>p.status==='rejected')?.reason ?? Error('Lookup incomplete');
  sql(`INSERT INTO directory_misses VALUES(?,?,1)
    ON CONFLICT(code) DO UPDATE SET checks=checks+1,stamp=excluded.stamp`,code,now);
  return {known:false,serverId:code};
}

export function directoryReport(sql, base, quickAt, next, now) {
  const groups=GROUPS.map(group=>({group,total:base?.rows.filter(r=>r.region===groupRegion(group) &&
    r.veteran===group.endsWith('/veterans')).length ?? 0}));
  return {groups, fullAt:base?.checkedAt, quickAt, next,
    delayed:!quickAt || now-quickAt>QUICK_INTERVAL*2 || !base || now-base.checkedAt>STALE_AFTER,
    failureCount:sql('SELECT count(*) AS n FROM directory_events WHERE stamp>=?',now-7*DAY)[0].n,
    missCount:sql('SELECT count(*) AS n FROM directory_misses WHERE stamp>=?',now-7*DAY)[0].n,
    failures:sql('SELECT stamp,kind,reason FROM directory_events WHERE stamp>=? ORDER BY stamp DESC LIMIT 16',now-7*DAY),
    misses:sql('SELECT code,stamp,checks FROM directory_misses WHERE stamp>=? ORDER BY stamp DESC LIMIT 30',now-7*DAY),
    archived:sql('SELECT count(*) AS n FROM state_runs WHERE lastSeen>=?',now-30*DAY)[0].n};
}
