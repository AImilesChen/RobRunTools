import { DurableObject } from 'cloudflare:workers';
import migration from './migrations/0001_directory.sql';
import activity from './migrations/0002_activity.sql';
import { checkOpenings, directoryReport, historyFor, limitedFetch, mergeRecent, pruneHistory, recordRows, resolveMissing } from './activity.mjs';
import { stateId, LIFETIME } from '../../src/lib/server-timer.mjs';
import { legacyPopulationSlot, syncTick } from './worker.mjs';
import { DIRECTORY_KEY, PREVIOUS_KEY, INTERVAL, QUICK_INTERVAL, activeStates } from '../../src/lib/server-directory.mjs';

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
    ctx.storage.sql.exec(activity);
    this.db = localDatabase(ctx.storage);
    this.sql = (query,...params) => ctx.storage.sql.exec(query,...params).toArray();
    this.legacySlot = legacyPopulationSlot(this.sql);
    this.pending = new Map();
    this.lookups = new Map();
    this.quickAt = Number(this.sql("SELECT value FROM directory_limits WHERE kind='quick'")[0]?.value || 0);
  }

  failure(kind,error) {
    const reason = String(error.message).match(/HTTP \d{3}|outdated page|shifted pages|Invalid State|Page boundaries moved|unexpectedly small|timeout|Request limit|Conflicting groups/i)?.[0] ?? 'sync error';
    const now=Date.now();
    if (this.sql('SELECT 1 FROM directory_events WHERE stamp>? AND kind=? AND reason=? LIMIT 1',now-60000,kind,reason).length) return;
    this.sql('INSERT INTO directory_events(stamp,kind,reason) VALUES(?,?,?)', now,kind,reason);
    console.error('Directory',kind,reason);
  }

  async alarm() {
    const store=this.ctx.storage, now=Date.now();
    const slot=Math.floor(now/INTERVAL)*INTERVAL;
    const quickSlot=Math.floor(now/QUICK_INTERVAL)*QUICK_INTERVAL;
    const next=quickSlot+QUICK_INTERVAL;
    const prior=await store.get('attempt');
    const attempt=prior?.slot===slot ? prior : {slot,count:0};
    if (this.legacySlot===slot && attempt.complete) {
      attempt.complete=false;
      attempt.count=0;
    }
    await store.setAlarm(Math.min(next,now+45000));
    if (prior?.slot!==slot) pruneHistory(this.sql,now);
    const fetcher=limitedFetch(this.sql,'sync');
    if (attempt.quickSlot!==quickSlot) {
      try {
        this.quickAt=await checkOpenings(this.sql,now,fetcher);
        this.sql("INSERT OR REPLACE INTO directory_limits VALUES('quick',?)",String(this.quickAt));
        this.cached=null;
        this.lookups.clear();
      } catch (err) { this.failure('openings',err); }
      attempt.quickSlot=quickSlot;
    }
    if (!attempt.complete && attempt.count<30) {
      attempt.count++;
      try {
        const result=await syncTick({SERVER_DB:this.db,SERVER_LIST:store,legacySlot:this.legacySlot},now,{fetcher});
        if (result==='published' || result==='complete') {
          const snapshot=JSON.parse(await store.get(DIRECTORY_KEY));
          recordRows(this.sql,snapshot.rows.map(r=>({...r,observed:r.observed??snapshot.checkedAt})));
          this.cached=null;
          this.lookups.clear();
          this.legacySlot=null;
          attempt.complete=true;
        }
      } catch (err) { this.failure('full',err); }
    }
    await store.put('attempt',attempt);
    if (attempt.complete || attempt.count>=30) await store.setAlarm(next);
  }

  async current(now) {
    if (this.cached && now<this.cached.until) return this.cached.data;
    for (const key of [DIRECTORY_KEY,PREVIOUS_KEY]) {
      const raw=await this.ctx.storage.get(key);
      if (!raw) continue;
      try {
        const data=JSON.parse(raw);
        const rows=mergeRecent(this.sql,{...data,rows:activeStates(data,now)},now);
        if (!rows.length) continue;
        const result={version:1,checkedAt:data.checkedAt,quickAt:this.quickAt,rows};
        this.cached={data:result,until:Math.min(now+60000,...rows.map(r=>r.start+LIFETIME))};
        return result;
      } catch (err) { console.error('Directory snapshot unavailable',err.name); }
    }
    return null;
  }

  async resolve(id,now) {
    const cached=this.lookups.get(id);
    if (cached?.until>now) return cached.data;
    if (this.pending.has(id)) return this.pending.get(id);
    if (this.pending.size>=3) throw Error('Request limit');
    const work=resolveMissing(this.sql,id,now,limitedFetch(this.sql,'search'));
    this.pending.set(id,work);
    try {
      const data=await work;
      this.cached=null;
      if (this.lookups.size>=256) this.lookups.delete(this.lookups.keys().next().value);
      this.lookups.set(id,{data,until:Math.min(now+60000,data.row?.wipeAt??Infinity)});
      return data;
    } finally { this.pending.delete(id); }
  }

  async fetch(request) {
    const store=this.ctx.storage, now=Date.now();
    const url=new URL(request.url);
    const alarm=await store.getAlarm();
    // Bring forward an alarm left by the former six-hour-only scheduler.
    const upgrade=this.legacySlot===Math.floor(now/INTERVAL)*INTERVAL && alarm>now+45000;
    if ((alarm===null || alarm>now+QUICK_INTERVAL || upgrade) && !this.starting) {
      this.starting=true;
      try { await store.setAlarm(now+1000); } finally { this.starting=false; }
    }
    const id=stateId(url.searchParams.get('id'));
    if (url.pathname==='/history' && id) return Response.json(historyFor(this.sql,id));
    if (url.pathname==='/resolve' && id) {
      try { return Response.json(await this.resolve(id,now)); }
      catch (err) {
        if (err.message!=='Request limit') this.failure('lookup',err);
        return Response.json({error:'Lookup unavailable'},{status:503});
      }
    }
    const data=await this.current(now);
    if (url.pathname==='/monitor') return Response.json(directoryReport(this.sql,data,this.quickAt,alarm,now));
    if (data) return Response.json(data);
    return Response.json({error:'Directory unavailable'},{status:503});
  }
}

export default {
  async fetch(request,env) {
    const url=new URL(request.url);
    const internal=url.hostname==='directory.internal';
    const routes=['/monitor','/resolve','/history','/list'];
    if (request.method!=='GET' || !routes.includes(url.pathname) || (!internal && url.pathname!=='/list')) {
      return new Response('Not found',{status:404});
    }
    return env.DIRECTORY.getByName('robrun-v1').fetch(request);
  },
};
