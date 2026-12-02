import test from 'node:test';
import assert from 'node:assert/strict';
import {DAY,LIFETIME,stateId,timerFromLifetime,timerFromOpening,timerState,cleanTimers,calendar} from '../src/lib/server-timer.mjs';
import {normalizeList,handleServerApi} from '../src/lib/server-api.mjs';
const anchor=Date.parse('2026-11-29T07:40:00Z');
test('State IDs accept observed display variants without conflating regions',()=>{
 assert.equal(stateId('EU-06288'),'EU-0 6288'); assert.equal(stateId('US-0 1659'),'US-0 1659');assert.equal(stateId('1659','us'),'US-0 1659');assert.equal(stateId('EU-0 1659','us'),'EU-0 1659');assert.equal(stateId('https://private/'),null);assert.equal(stateId('0'),null);
});
test('Lifetime computes a one-shot 168-hour end, then remains reached',()=>{
 const t=timerFromLifetime(5,6,30,anchor);assert.equal(t.wipeAt-anchor,DAY+17.5*3600000);assert.equal(timerState(t,t.wipeAt+DAY).reached,true);assert.equal(timerState(t,t.wipeAt+DAY).remaining,0);assert.equal(timerState(t,t.wipeAt+DAY).progress,1);
 assert.equal(timerState(timerFromOpening(anchor),anchor-3600000).remaining,LIFETIME+3600000);assert.equal(timerState(timerFromOpening(anchor),anchor-1).future,true);
});
test('Lifetime rejects invalid units and future readings; exactly 7 days is reached',()=>{
 for(const args of [[1,24,0],[-1,0,0],[0,0,60],[7,1,0],[1.1,0,0]])assert.throws(()=>timerFromLifetime(...args,anchor));
 assert.throws(()=>timerFromLifetime(0,0,0,Date.now()+120000));assert.equal(timerState(timerFromLifetime(7,0,0,anchor),anchor).remaining,0);
});
test('Opening spans DST as elapsed hours; local time changes correctly',()=>{
 const t=timerFromOpening(Date.parse('2026-10-29T12:00:00-04:00'));assert.equal(t.wipeAt-t.startAt,LIFETIME);
 const f=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',hour:'numeric',hourCycle:'h23'});assert.equal(f.format(t.startAt),'12');assert.equal(f.format(t.wipeAt),'11');
});
test('Saved legacy custom periods and v2 records survive; corrupted rows are rejected',()=>{
 const r=cleanTimers([{name:'Old 4-day timer',startAt:anchor,periodDays:4},{name:'Invalid',startAt:NaN,periodDays:7}]);assert.equal(r.length,1);assert.equal(r[0].periodDays,4);assert.equal(r[0].wipeAt,anchor+4*DAY);assert.equal(r[0].source,'legacy');assert.deepEqual(cleanTimers(r),r);assert.deepEqual(cleanTimers({...r}),[]);
 assert.equal(cleanTimers([{...r[0],wipeAt:anchor}]).length,0);
});
test('Calendar contains exact UTC time, reminder, and escaped user content',()=>{
 const t={...timerFromOpening(anchor),name:'My; timer,\nBEGIN:VEVENT'};const c=calendar(t,anchor);assert.ok(c.includes('DTSTART:20261206T074000Z\r\n'));assert.ok(c.includes('TRIGGER:-PT1H'));assert.equal(c.split('\r\n').filter(l=>l==='BEGIN:VEVENT').length,1);assert.ok(c.includes('My\\; timer\\,\\nBEGIN:VEVENT'));
});
const feed={maintenant:anchor/1000,regions:{'eu-0':{vu:anchor/1000,ip:'not-forwarded',serveurs:[{id:6288,cree:(anchor-2040000)/1000,pop:4609},{id:6288,cree:(anchor-2040000)/1000,pop:4609},{id:0,cree:0,pop:99}]},'us-0':{vu:anchor/1000,serveurs:[{id:6288,cree:(anchor-100000)/1000,pop:123}]}}};
test('Full list normalizer validates records, keeps both regions and strips network addresses',()=>{
 const d=normalizeList(feed,anchor);assert.equal(d.rows.length,2);assert.equal(d.rows[1].serverId,'EU-0 6288');assert.equal(d.rows[1].wipeAt-d.rows[1].startAt,LIFETIME);assert.equal(JSON.stringify(d).includes('not-forwarded'),false);assert.throws(()=>normalizeList({regions:{}},anchor));
});
test('List endpoint accepts the current Tracker format and keeps region observation times', async () => {
 const updated = Date.now() / 1000, opened = updated - 3600;
 const currentFeed = {
   now: updated,
   regions: {
     'eu-0': { updated, servers: [{ id: 6288, opened, pop: 0 }, null] },
     'us-0': { updated: updated - 5, servers: [{ id: 6288, opened, pop: null }] },
   },
 };
 const request = new Request('https://example.test/api/servers/list');
 const response = await handleServerApi(request, { fetcher: async () => Response.json(currentFeed) });
 assert.equal(response.status, 200);
 const { rows, checkedAt } = await response.json();
 assert.equal(rows.length, 2);
 assert.equal(checkedAt, Math.round((updated - 5) * 1000));
 assert.deepEqual(rows.map(row => [row.serverId, row.startAt, row.population]), [
   ['EU-0 6288', Math.round(opened * 1000), 0],
   ['US-0 6288', Math.round(opened * 1000), null],
 ]);
});
test('API only permits allowlisted endpoints and validates IDs before fetch',async()=>{
 let calls=0;const fetcher=async()=>{calls++;throw Error('unused');};assert.equal((await handleServerApi(new Request('https://example.test/api/servers/list',{method:'POST'}),{fetcher})).status,405);assert.equal((await handleServerApi(new Request('https://example.test/api/servers/lookup?id=https://evil.test'),{fetcher})).status,400);assert.equal((await handleServerApi(new Request('https://example.test/api/servers/other'),{fetcher})).status,404);assert.equal(calls,0);
});
test('Upstream failures are 503, never a fake zero-player success',async()=>{
 const r=await handleServerApi(new Request('https://example.test/api/servers/overview'),{fetcher:async()=>new Response('{"response":{"result":0}}')});assert.equal(r.status,503);assert.equal((await r.json()).players,undefined);
});
test('Steam and missing-ID contracts produce explicit success/not-found states',async()=>{
 const r=await handleServerApi(new Request('https://example.test/api/servers/overview'),{fetcher:async()=>Response.json({response:{result:1,player_count:123}})});assert.equal((await r.json()).players,123);
 const n=await handleServerApi(new Request('https://example.test/api/servers/lookup?id=EU-0%206288'),{fetcher:async()=>Response.json({known:false})});assert.deepEqual(await n.json(),{known:false,serverId:'EU-0 6288'});
});
test('Steam fallback preserves provider and observation time, rejecting old snapshots',async()=>{
 const ts=new Date().toISOString();
 const fetcher=async url=>url.includes('steampowered')?new Response('',{status:503}):Response.json({players:456,ts,stale:false});
 const value=await (await handleServerApi(new Request('https://example.test/api/servers/overview'),{fetcher})).json();assert.equal(value.source,'Steam via ROB RUN Status');assert.equal(value.checkedAt,Date.parse(ts));
 const old=async url=>url.includes('steampowered')?new Response('',{status:503}):Response.json({players:456,ts:'2026-01-01T00:00:00Z',stale:false});assert.equal((await handleServerApi(new Request('https://example.test/api/servers/overview'),{fetcher:old})).status,503);
});
test('Steam observations expire at one minute without resetting the edge cache lifetime', async t => {
 let now = Date.now();
 let calls = 0;
 t.mock.method(Date, 'now', () => now);
 t.mock.method(globalThis, 'fetch', async url => url.includes('steampowered')
   ? Response.json({response:{result:1,player_count:++calls}})
   : new Response('', {status:503}));
 const request = () => new Request('https://example.test/api/servers/overview');
 const [first, parallel] = await Promise.all([handleServerApi(request()), handleServerApi(request())]);
 assert.equal((await first.json()).players, 1);
 assert.equal((await parallel.json()).players, 1);
 assert.match(first.headers.get('Cache-Control'), /max-age=60$/);
 now += 42_000;
 const cached = await handleServerApi(request());
 assert.equal((await cached.json()).players, 1);
 assert.match(cached.headers.get('Cache-Control'), /max-age=18$/);
 now += 18_000;
 assert.equal((await (await handleServerApi(request())).json()).players, 2);
 assert.equal(calls, 2);
});
test('a stalled Steam request does not delay a valid status observation', async () => {
 const fetcher = url => url.includes('steampowered')
   ? new Promise(() => {})
   : Promise.resolve(Response.json({players:456,ts:new Date().toISOString(),stale:false}));
 const response = await handleServerApi(new Request('https://example.test/api/servers/overview'), {fetcher});
 assert.equal(response.status, 200);
 assert.equal((await response.json()).players, 456);
});
test('Long Unicode calendar labels fold without breaking UTF-8 or introducing properties',()=>{
 const c=calendar({...timerFromOpening(anchor),name:'我的服务器'.repeat(15)+'\rEND:VEVENT'},anchor);
 for(const line of c.split('\r\n'))assert.ok(Buffer.byteLength(line,'utf8')<=75);
 const unfolded=c.replace(/\r\n /g,'');assert.ok(unfolded.includes('我的服务器'.repeat(15)));assert.equal(c.split('\r\n').filter(l=>l==='END:VEVENT').length,1);
});
