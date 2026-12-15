import test from 'node:test';
import assert from 'node:assert/strict';
import { localBindings } from './server-directory-local.mjs';
import { DAY } from '../src/lib/server-timer.mjs';
import { matchStates } from '../src/lib/server-directory.mjs';
import { handleServerApi } from '../src/lib/server-api.mjs';
import { checkOpenings, directoryReport, historyFor, limitedFetch, mergeRecent, pruneHistory, recordRows, resolveMissing } from '../cloudflare/server-directory/activity.mjs';
import { serverMonitorView } from '../cloudflare/feedback/server-monitor.mjs';
import { onRequest } from '../functions/admin/index.js';

const now=Date.now(), minute=60000;
function database(t) {
  const env=localBindings();
  t.after(env.close);
  return env.sql;
}
const past={id:2385,name:'Lone Ridge',startTs:now-9*DAY,lastSeen:now-2*DAY-5000};
const recent={id:1346,name:'Hidden Tierra',startTs:now-minute,occupancy:0};
function sample(input) {
  const q=new URL(input).searchParams, region=q.get('region'), type=q.get('type');
  assert.equal(q.get('sort'),'age');
  assert.equal(q.get('desc'),'0');
  const veteran=type==='veterans';
  const row=region==='eu' && veteran?recent:{...recent,id:veteran?12:13,occupancy:veteran?1:2};
  const servers=q.has('q') && q.get('q')!==String(row.id)?[]:[row];
  return Response.json({region:{id:region,unavailable:false,fetchedAt:now,closed:region==='na'&&veteran?[past]:[]},
    type,page:1,pageSize:25,pages:1,total:servers.length,servers});
}
test('newest four groups overlay a complete snapshot, failed refresh cannot replace them',async t=>{
  const sql=database(t);
  assert.equal(await checkOpenings(sql,now,sample),now);
  const base={checkedAt:now-minute,rows:[{region:'eu',id:67,veteran:true,name:'Base',start:now-DAY}]};
  const rows=mergeRecent(sql,base,now);
  assert.equal(rows.length,5);
  assert.deepEqual(matchStates(rows,{region:'eu',level:'0'},now).map(r=>r.id),[1346]);
  assert.equal(matchStates(rows,{region:'us',level:'1'},now)[0].id,12);
  assert.equal(historyFor(sql,'EU-0 2385').runs.length,0);
  await assert.rejects(checkOpenings(sql,now,url=>url.includes('region=eu')?new Response(null,{status:503}):sample(url)),/503/);
  assert.deepEqual(mergeRecent(sql,base,now),rows);
});
test('a reused ID preserves its old last sighting without reviving the closed timer',async t=>{
  const sql=database(t);
  const ended=await resolveMissing(sql,'US-0 2385',now,sample,()=>assert.fail());
  assert.equal(ended.ended.lastSeen,past.lastSeen);
  assert.equal(ended.partial,false);
  assert.equal(ended.row,undefined);
  const row={region:'us',id:2385,name:'New',start:now-5000,veteran:true,level:0,observed:now};
  recordRows(sql,[row]);
  recordRows(sql,[{...row,level:1,observed:now+minute}]);
  recordRows(sql,[row]);
  const history=historyFor(sql,'US-0 2385');
  assert.equal(history.runs.length,2);
  assert.deepEqual(history.levels.map(v=>v.level),[1,0]);
  assert.equal(mergeRecent(sql,{checkedAt:now-1000,rows:[]},now+minute)[0].level,1);
  recordRows(sql,[{...row,lastSeen:now+minute,observed:now+2*minute,level:null}]);
  assert.equal(mergeRecent(sql,{checkedAt:now,rows:[row]},now+3*minute).length,0);
  pruneHistory(sql,now+32*DAY);
  assert.equal(historyFor(sql,'US-0 2385').runs.length,0);
  assert.equal(historyFor(sql,'US-0 2385').levels.length,0);
});
test('ID search checks both types, misses exclude service outages and confirmed past cycles',async t=>{
  const sql=database(t), calls=[];
  const active=await resolveMissing(sql,'EU-0 1346',now,url=>{calls.push(url);return sample(url)},()=>assert.fail());
  assert.equal(calls.length,2);
  assert.equal(active.row.startAt,recent.startTs);
  assert.ok(active.row.veteran);
  await resolveMissing(sql,'US-0 222',now,sample,()=>({known:false}));
  await assert.rejects(resolveMissing(sql,'US-0 223',now,()=>new Response(null,{status:503}),()=>({known:false})));
  const report=directoryReport(sql,null,0,null,now);
  assert.equal(report.delayed,true);
  assert.deepEqual(report.misses.map(m=>m.code),['US-0 222']);
});
test('rolling search budget reserves sync capacity, honors Retry-After and bounds the fallback separately',async t=>{
  let clock=now;
  const sql=database(t), run=(kind,fetcher=()=>new Response())=>limitedFetch(sql,kind,fetcher,()=>clock)('https://example.test');
  for(let i=0;i<6;i++) await run('search');
  await assert.rejects(run('search'),/limit/);
  for(let i=0;i<14;i++) await run('sync');
  await assert.rejects(run('sync'),/limit/);
  clock+=minute;
  await run('sync',()=>new Response(null,{status:429,headers:{'Retry-After':'180'}}));
  clock+=minute;
  await assert.rejects(run('search'),/limit/);
  for(let i=0;i<6;i++) await run('backup');
  await assert.rejects(run('backup'),/limit/);
  clock+=2*minute;
  await run('sync');
});
test('public history accepts canonical IDs only, monitor requires admin authentication',async t=>{
  const sql=database(t), calls=[];
  const env={SERVER_DIRECTORY:{fetch:async input=>{
    calls.push(input);
    if (input.endsWith('/monitor')) return Response.json(directoryReport(sql,null,0,null,now));
    return Response.json(historyFor(sql,'US-0 2385'));
  }}};
  const api=path=>handleServerApi(new Request('https://robrun.win/api/servers/'+path),{env});
  assert.equal((await api('monitor')).status,404);
  assert.equal((await api('history?id=invalid')).status,400);
  const denied=await onRequest({env,request:new Request('https://robrun.win/admin/?view=servers')});
  assert.equal(denied.status,403);
  assert.equal(calls.length,0);
  assert.equal((await api('history?id=US0-2385')).status,200);
  assert.equal(calls[0],'https://directory.internal/history?id=US-0%202385');
  assert.match(await serverMonitorView(env),/更新延迟/);
  assert.match(await serverMonitorView({}),/暂时无法读取/);
});
