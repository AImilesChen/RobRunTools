import test from 'node:test';
import assert from 'node:assert/strict';
import { GROUPS, DIRECTORY_KEY, PREVIOUS_KEY, INTERVAL, normalizePage, activeStates, matchStates, stateTimer } from '../src/lib/server-directory.mjs';
import { handleServerApi, readDirectory } from '../src/lib/server-api.mjs';
import { LIFETIME, cleanTimers } from '../src/lib/server-timer.mjs';
import { localBindings } from './server-directory-local.mjs';
import { legacyPopulationSlot, syncTick } from '../cloudflare/server-directory/worker.mjs';
import { onRequest } from '../functions/api/servers/[action].js';

const minute = 60000;
const slot = Math.floor(Date.now()/INTERVAL)*INTERVAL;
const now = slot + minute;
const pageFor = (group, time = now, id = 100 + GROUPS.indexOf(group)) => {
  const [area,type] = group.split('/');
  return { region:{id:area,unavailable:false,fetchedAt:time},type,page:1,pages:1,total:1,pageSize:25,
    servers:[{id,name:'Golden Springs',startTs:time-3600000}] };
};
const tick = (env, time, transform = p=>p) => syncTick(env, time, {now:time,fetcher:async (url,opts)=>{
  const u = new URL(url);
  assert.equal(u.origin,'https://metaforge.app');
  assert.match(opts.headers['User-Agent'],/robrun.win/);
  const q = u.searchParams;
  const group = q.get('region') + '/' + q.get('type');
  const p = transform(pageFor(group,time),group,Number(q.get('page')));
  return p instanceof Response ? p : Response.json(p);
}});
const bindings = t => {
  const env = localBindings();
  t.after(()=>env.close());
  return env;
};
async function publish(env, start = now) {
  assert.equal(await tick(env,start),'collecting');
  assert.equal(await tick(env,start+minute),'published');
  assert.equal(await tick(env,start+minute*2),'complete');
}

test('backfill a previous-format snapshot once in the same window, preserving it during staging and rollback',async t=>{
  const env=bindings(t);
  await publish(env);
  assert.equal(legacyPopulationSlot(env.sql),null);
  const old=JSON.parse(env.store.get(DIRECTORY_KEY));
  for (const r of old.rows) { delete r.level; delete r.observed; }
  const payload=JSON.stringify(old);
  env.store.set(DIRECTORY_KEY,payload);
  env.sql('UPDATE directory_snapshots SET payload=? WHERE slot=?',payload,slot);
  env.legacySlot=legacyPopulationSlot(env.sql);
  assert.equal(env.legacySlot,slot);
  assert.equal(await tick(env,now+3*minute,p=>{p.servers[0].occupancy=0;return p}),'collecting');
  assert.equal(env.store.get(DIRECTORY_KEY),payload);
  env.legacySlot=legacyPopulationSlot(env.sql);
  assert.equal(await tick(env,now+4*minute),'published');
  assert.equal(env.store.get(PREVIOUS_KEY),payload);
  assert.ok(JSON.parse(env.store.get(DIRECTORY_KEY)).rows.every(r=>r.level===0));
  env.legacySlot=legacyPopulationSlot(env.sql);
  assert.equal(env.legacySlot,null);
  assert.equal(await tick(env,now+5*minute),'complete');
  await publish(env,now+INTERVAL);
});

test('strict region, paging, freshness and State validation',()=>{
  const p = pageFor(GROUPS[0]);
  for(const invalid of [{page:2},{total:2},{pages:2},{type:'unrecognized'},
    {region:{...p.region,unavailable:true}},{region:{...p.region,id:'na'}},
    {region:{...p.region,fetchedAt:now-61*minute}},{servers:[{...p.servers[0],startTs:now+2*minute}]}])
    assert.throws(()=>normalizePage({...p,...invalid},GROUPS[0],1,now));
});

test('timer, local search, saved cycle and end transitions are keyed by region and opening',()=>{
  const row = {id:2385,region:'eu',name:'Silver Heights',start:now-minute,veteran:true};
  const ending = {...row,id:77,veteran:false,start:now-LIFETIME+minute};
  const rows=[row,ending];
  const find=(params,time=now)=>matchStates(rows,{region:'eu',...params},time);
  assert.deepEqual(find({query:'US0-2385'}),[]);
  assert.deepEqual(find({query:'23'}),[row]);
  assert.deepEqual(find({query:'silver',cohort:'veterans'}),[row]);
  assert.deepEqual(find({filter:'new'}),[row]);
  assert.deepEqual(find({filter:'ending'}),[ending]);
  assert.deepEqual(find({order:'ending'}),[ending,row]);
  const saved=cleanTimers([{...stateTimer(row,now),name:'My State'}]);
  assert.equal(saved[0].source,'metaforge');
  assert.deepEqual(find({filter:'saved',saved}),[row]);
  assert.deepEqual(find({filter:'saved',saved:[{...saved[0],startAt:now-LIFETIME}]}),[]);
  assert.deepEqual(activeStates({version:1,checkedAt:now,rows},now+minute),[row]);
  assert.throws(()=>activeStates({version:1,checkedAt:now,rows:[row,row]},now));
});

test('incomplete generation and retries do not replace last good data or ignore Retry-After',async t=>{
  const env=bindings(t);
  await publish(env);
  const before = env.store.get(DIRECTORY_KEY);
  const next=now+INTERVAL;
  await assert.rejects(tick(env,next,(p,g)=>g===GROUPS[1]?new Response(null,{status:429,headers:{'Retry-After':'180'}}):p),/429/);
  assert.equal(await tick(env,next+minute),'waiting');
  assert.equal(env.store.get(DIRECTORY_KEY),before);
  assert.equal((await readDirectory(env,next+31*minute)).delayed,true);
  let requests=0;
  assert.equal(await tick(env,next+3*minute,p=>{requests++;return p}),'collecting');
  assert.equal(requests,1);
  assert.equal(await tick(env,next+4*minute),'published');
  assert.equal(env.store.get(PREVIOUS_KEY),before);
  assert.equal((await readDirectory(env,next+4*minute)).checkedAt,next);
  assert.equal(await readDirectory(env,next+LIFETIME+4*minute),null);
});

test('transport errors, conflicting regions and large drops cannot overwrite a live generation',async t=>{
  const env=bindings(t);
  await tick(env,now,p=>({...p,total:3,servers:[0,10,20].map(offset=>({...p.servers[0],id:p.servers[0].id+offset}))}));
  assert.equal(await tick(env,now+minute),'published');
  const next=now+INTERVAL;
  const before=env.store.get(DIRECTORY_KEY);
  await assert.rejects(tick(env,next,()=>{ throw Error('request timed out') }),/timed out/);
  await tick(env,next+minute);
  await assert.rejects(tick(env,next+2*minute),/unexpectedly small/);
  assert.equal(env.store.get(DIRECTORY_KEY),before);
  await tick(env,next+3*minute,(p,g)=>g===GROUPS[1]?{...p,servers:[{...p.servers[0],id:100}]}:p);
  await assert.rejects(tick(env,next+4*minute),/shifted/);
  assert.equal(env.store.get(DIRECTORY_KEY),before);
});

test('a disappearing last page does not strand the next sync or lose other groups',async t=>{
  const env=bindings(t);
  await tick(env,now,(p,g)=>g===GROUPS[0]?{...p,pageSize:1,total:2,pages:2}:p);
  await assert.rejects(tick(env,now+minute),/decreased/);
  const groups=[];
  await tick(env,now+2*minute,(p,g)=>{groups.push(g);return p});
  assert.deepEqual(groups,[GROUPS[0]]);
  assert.equal(await tick(env,now+3*minute),'published');
});

test('duplicate records across pages restart the affected group',async t=>{
  const env=bindings(t);
  const duplicate=(p,g,page)=>g===GROUPS[0]?{...p,pageSize:1,total:2,pages:2,page}:p;
  await tick(env,now,duplicate);
  await tick(env,now+minute,duplicate);
  await assert.rejects(tick(env,now+2*minute),/shifted/);
  assert.equal(env.store.size,0);
  await publish(env,now+3*minute);
  assert.equal((await readDirectory(env,now+6*minute)).rows.length,4);
});

test('KV outage preserves the published D1 snapshot, retry needs no network, previous KV is usable',async t=>{
  const env=bindings(t);
  await publish(env);
  const next=now+INTERVAL;
  await tick(env,next);
  const put=env.SERVER_LIST.put;
  env.SERVER_LIST.put=()=>{throw Error('offline')};
  await assert.rejects(tick(env,next+minute),/offline/);
  env.store.clear();
  assert.equal((await readDirectory(env,next+minute)).checkedAt,now);
  env.SERVER_LIST.put=put;
  assert.equal(await tick(env,next+2*minute,()=>{throw Error('unexpected fetch')}),'published');
  env.store.set(DIRECTORY_KEY,'invalid');
  assert.equal((await readDirectory(env,next+2*minute)).checkedAt,next);
  assert.equal((await readDirectory({SERVER_LIST:env.SERVER_LIST},next+2*minute)).checkedAt,now);
});

test('public list and exact matching use cache, missing US ID never returns the EU State',async t=>{
  const env=bindings(t);
  const row = {id:2385,region:'eu',name:'Silver Heights',start:Date.now()-3600000,veteran:true};
  env.store.set(DIRECTORY_KEY,JSON.stringify({version:1,checkedAt:Date.now(),rows:[row]}));
  const calls=[];
  const req=path=>handleServerApi(new Request('https://robrun.win/api/servers/'+path),{env,fetcher:async url=>{
    calls.push(url);return Response.json({known:false});
  }});
  assert.equal((await (await req('list')).json()).rows.length,1);
  assert.equal((await (await req('lookup?id=EU0-2385')).json()).row.serverId,'EU-0 2385');
  assert.equal(calls.length,0);
  assert.equal((await (await req('lookup?id=US0-2385')).json()).known,false);
  assert.equal(calls.length,1);
  assert.equal(new URL(calls[0]).hostname,'robrunstatus.com');
  env.store.clear();
  assert.equal((await req('list')).status,503);
  assert.equal(calls.length,1);
});

test('bound collector serves both list and exact lookup with fixed, private requests',async ()=>{
  const row = {id:2875, region:'us', name:'Green', start:Date.now()-minute, veteran:true};
  const env = {SERVER_DIRECTORY:{fetch:async url=>{
    assert.equal(url,'https://directory.internal/list');
    return Response.json({version:1,checkedAt:Date.now(),rows:[row]});
  }}};
  const run=path=>handleServerApi(new Request('https://robrun.win/api/servers/'+path),
    {env,fetcher:()=>{throw Error('unexpected upstream')}});
  assert.deepEqual((await (await run('list?user=custom')).json()).rows,[row]);
  assert.equal((await (await run('lookup?id=US0-2875')).json()).row.serverId,'US-0 2875');
  env.SERVER_DIRECTORY.fetch=async()=>new Response(null,{status:503});
  assert.equal((await run('list')).status,503);
});

test('Pages edge uses one list cache key and never caches failures',async t=>{
  const env=bindings(t), cache = new Map();
  const prior=globalThis.caches;
  t.after(()=>{ if(prior) globalThis.caches=prior;else delete globalThis.caches; });
  globalThis.caches={default:{match:async k=>cache.get(k.url)?.clone(),put:async(k,r)=>cache.set(k.url,r)}};
  const page=(qs='')=>onRequest({env,params:{action:'list'},waitUntil:()=>{},request:new Request('https://robrun.win/api/servers/list'+qs)});
  assert.equal((await page()).status,503);
  assert.equal(cache.size,0);
  env.store.set(DIRECTORY_KEY,JSON.stringify({version:1,checkedAt:Date.now(),rows:[
    {id:37,region:'us',veteran:false,start:Date.now()-minute,name:'Town'}]}));
  assert.equal((await page('?region=us')).status,200);
  env.store.clear();
  assert.equal((await page('?other=1')).status,200);
  assert.equal(cache.size,1);
});
