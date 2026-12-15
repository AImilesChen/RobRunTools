import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { syncTick } from '../cloudflare/server-directory/worker.mjs';
import { INTERVAL, DIRECTORY_KEY } from '../src/lib/server-directory.mjs';

export function localBindings() {
  const store = new Map();
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('../cloudflare/server-directory/migrations/0001_directory.sql', import.meta.url),'utf8'));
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
    const {rows,checkedAt} = JSON.parse(payload);
    mkdirSync('.cache',{recursive:true});
    writeFileSync('.cache/server-directory.json',payload);
    console.log({calls, ticks:i+1, checkedAt:new Date(checkedAt), total:rows.length,
      groups:Object.fromEntries(Object.entries(Object.groupBy(rows,r=>r.region + (r.veteran ? '-veterans':'-first-timers'))).map(([k,v])=>[k,v.length])),
      bytes:Buffer.byteLength(payload)});
    break;
  }
  env.close();
  if (!env.store.has(DIRECTORY_KEY)) throw Error('Incomplete capture');
}
