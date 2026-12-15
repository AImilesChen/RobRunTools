import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { syncTick } from '../cloudflare/server-directory/worker.mjs';
import { checkOpenings, historyFor, mergeRecent, recordRows } from '../cloudflare/server-directory/activity.mjs';
import { stateId } from '../src/lib/server-timer.mjs';
import { INTERVAL, DIRECTORY_KEY } from '../src/lib/server-directory.mjs';

export function localBindings() {
  const store = new Map();
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('../cloudflare/server-directory/migrations/0001_directory.sql', import.meta.url),'utf8'));
  db.exec(readFileSync(new URL('../cloudflare/server-directory/migrations/0002_activity.sql', import.meta.url),'utf8'));
  const prepare = (sql, args = []) => {
    const stmt = db.prepare(sql);
    return {
      bind: (...values) => prepare(sql,values),
      run: () => ({meta:stmt.run(...args)}),
      first: field => {
        const row = stmt.get(...args);
        return (field ? row?.[field] : row) ?? null;
      },
      all: () => ({results:stmt.all(...args)}),
    };
  };
  function batch(commands) {
    db.exec('BEGIN');
    try {
      const results = commands.map(cmd => cmd.run());
      db.exec('COMMIT');
      return results;
    } catch (e) { db.exec('ROLLBACK'); throw e; }
  }
  return {
    SERVER_DB: {prepare,batch}, store, close: () => db.close(),
    sql:(query,...args)=>db.prepare(query).all(...args),
    SERVER_LIST: {get: key => store.get(key) ?? null, put: (key,value) => store.set(key,value)},
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const pages = JSON.parse(readFileSync(process.argv[2],'utf8'));
  const env = localBindings();
  const base = Math.max(...pages.map(p => p.region.fetchedAt)) + 1000;
  const slot = Math.floor(base / INTERVAL) * INTERVAL;
  let calls = 0;
  const fetcher = async url => {
    const q = new URL(url).searchParams;
    const part = pages.find(p => p.region.id === q.get('region') && p.type === q.get('type') && p.page === Number(q.get('page')));
    calls++;
    return part ? Response.json(part) : new Response(null,{status:503});
  };
  for (let i = 0; i < 30; i++) {
    const now = base + i*60000;
    if (await syncTick(env,slot,{now,fetcher}) !== 'published') continue;
    const payload = env.store.get(DIRECTORY_KEY);
    const snapshot=JSON.parse(payload);
    const quick=process.argv.slice(3).map(path=>JSON.parse(readFileSync(path,'utf8')));
    if (quick.length) {
      const time=Math.max(...quick.map(p=>p.region.fetchedAt));
      recordRows(env.sql,snapshot.rows);
      snapshot.quickAt=await checkOpenings(env.sql,time,async url=>{
        const q=new URL(url).searchParams;
        return Response.json(quick.find(p=>p.type===q.get('type') && p.region.id===q.get('region')));
      });
      snapshot.rows=mergeRecent(env.sql,snapshot,time);
      const codes=env.sql('SELECT DISTINCT id,region FROM state_runs').map(r=>stateId(r.id,r.region));
      snapshot.history=Object.fromEntries(codes.map(code=>[code,historyFor(env.sql,code)]));
    }
    const {rows,checkedAt} = snapshot;
    mkdirSync('.cache',{recursive:true});
    writeFileSync('.cache/server-directory.json',JSON.stringify(snapshot));
    console.log({calls, ticks:i+1, checkedAt:new Date(checkedAt), total:rows.length,
      groups:Object.fromEntries(Object.entries(Object.groupBy(rows,r=>r.region + (r.veteran ? '-veterans':'-first-timers'))).map(([k,v])=>[k,v.length])),
      bytes:Buffer.byteLength(payload)});
    break;
  }
  env.close();
  if (!env.store.has(DIRECTORY_KEY)) throw Error('Incomplete capture');
}
