import { DurableObject } from 'cloudflare:workers';
import migration from './migrations/0001_directory.sql';
import { syncTick } from './worker.mjs';
import { DIRECTORY_KEY, PREVIOUS_KEY, INTERVAL, activeStates } from '../../src/lib/server-directory.mjs';

// One SQLite-backed object owns staging, publication and the two cached generations.
function localDatabase(storage) {
  const prepare = (query, values = []) => {
    const exec = () => storage.sql.exec(query, ...values);
    return {
      bind: (...args) => prepare(query, args),
      run: () => ({meta:{changes:exec().rowsWritten}}),
      all: () => ({results:exec().toArray()}),
      first: () => exec().toArray()[0] ?? null,
    };
  };
  return {prepare, batch: commands => storage.transactionSync(() => commands.map(c => c.run()))};
}

export class StateDirectory extends DurableObject {
  constructor(ctx, env) {
    super(ctx,env);
    ctx.storage.sql.exec(migration);
    this.db = localDatabase(ctx.storage);
  }
  async alarm() {
    const store = this.ctx.storage;
    const now = Date.now();
    const slot = Math.floor(now/INTERVAL)*INTERVAL;
    const next = slot + INTERVAL;
    const attempt = await store.get('attempt');
    const count = attempt?.slot === slot ? attempt.count + 1 : 1;
    await store.put('attempt',{slot,count});
    // Schedule before any external I/O so a timeout cannot stop collection.
    await store.setAlarm(count >= 30 ? next : Math.min(next,now+45000));
    try {
      const result = await syncTick({SERVER_DB:this.db,SERVER_LIST:store},now);
      if (result !== 'waiting') await store.delete('lastIssue');
      if (result === 'published' || result === 'complete') {
        await store.setAlarm(next);
        console.log('Directory cycle',result);
      }
    } catch (err) {
      const reason = String(err.message);
      await store.put('lastIssue', reason.match(/HTTP \d{3}|outdated page|shifted pages|Invalid State|Page boundaries moved|unexpectedly small|timeout/i)?.[0] ?? 'sync error');
      console.error('Directory retry',count, String(err.message).slice(0,140));
    }
  }
  async fetch() {
    const store = this.ctx.storage;
    // A first read starts the scheduler once. Readers cannot choose the URL or force updates.
    if ((await store.getAlarm()) === null) await store.setAlarm(Date.now()+1000);
    for (const key of [DIRECTORY_KEY,PREVIOUS_KEY]) {
      const raw = await store.get(key);
      if (!raw) continue;
      try {
        const data = JSON.parse(raw);
        const rows = activeStates(data);
        if (rows.length) return Response.json({version:1, checkedAt:data.checkedAt, rows, source:'MetaForge', sourceUrl:'https://metaforge.app/'},{
          headers:{'Cache-Control':'public, max-age=60','X-Robots-Tag':'noindex'}
        });
      } catch { /* Try the previous valid generation. */ }
    }
    const staged = this.db.prepare('SELECT count(*) AS pages FROM directory_pages').first().pages;
    return Response.json({error:'Directory unavailable', staged, issue:await store.get('lastIssue'), nextAttempt:await store.getAlarm()},
      {status:503,headers:{'Cache-Control':'no-store','X-Robots-Tag':'noindex'}});
  }
}

export default {
  async fetch(request,env) {
    const url = new URL(request.url);
    if (request.method !== 'GET' || url.pathname !== '/list' || url.search) return new Response('Not found',{status:404});
    const store = env.DIRECTORY.getByName('robrun-v1');
    return store.fetch('https://directory.internal/list');
  },
};
