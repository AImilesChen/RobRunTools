import test from 'node:test';
import assert from 'node:assert/strict';
import {DAY,LIFETIME,stateId,timerFromLifetime,timerFromOpening,timerState,cleanTimers,calendar} from '../src/lib/server-timer.mjs';
import {nextOpening, openingCountdown, openingCalendar} from '../src/lib/server-schedule.mjs';
import {handleServerApi} from '../src/lib/server-api.mjs';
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
test('missing directory bindings never trigger an upstream feed request or report zero States', async () => {
 let calls=0;
 const res=await handleServerApi(new Request('https://example.test/api/servers/list'),{fetcher:async()=>{calls++;}});
 assert.equal(res.status,503);
 assert.equal((await res.json()).rows,undefined);
 assert.equal(calls,0);
});
test('daily plans roll over exactly at opening, independent of viewer timezone',()=>{
 const next=(region,iso)=>new Date(nextOpening(region,Date.parse(iso))).toISOString();
 assert.equal(next('eu','2026-12-14T16:59:59Z'),'2026-12-14T17:00:00.000Z');
 assert.equal(next('eu','2026-12-14T17:00:00Z'),'2026-12-15T17:00:00.000Z');
 assert.equal(next('us','2026-12-14T00:59:59Z'),'2026-12-14T01:00:00.000Z');
 assert.equal(next('us','2026-12-14T01:00:00Z'),'2026-12-15T01:00:00.000Z');
 assert.equal(next('us','2026-07-25T23:59:59Z'),'2026-07-26T00:00:00.000Z');
 assert.throws(()=>nextOpening('unknown'));
 assert.throws(()=>nextOpening('us', NaN));
});
test('New York daily windows can span 23 or 25 hours, unlike State lifetimes',()=>{
 for (const [date,hours] of [['2027-03-14T01:00:00Z',23],['2027-11-07T00:00:00Z',25]]) {
   const start=Date.parse(date);
   assert.equal(nextOpening('us',start)-start,hours*3600000);
   assert.equal(timerFromOpening(start).wipeAt-start,168*3600000);
 }
 assert.equal(openingCountdown(1),'00:00:01');
 assert.equal(openingCountdown(25*3600000),'25:00:00');
});
test('calendar exports the next scheduled opening, never an inferred raid or past alarm',()=>{
 const file=openingCalendar('us',Date.parse('2026-12-14T00:20:00Z'));
 assert.match(file,/DTSTART:20261214T010000Z/);
 assert.match(file,/TRIGGER:-PT10M/);
 assert.doesNotMatch(file,/Federal Raid|RRULE/);
 assert.match(openingCalendar('eu',Date.parse('2026-12-14T16:56:00Z')),/TRIGGER:PT0S/);
});
test('API only permits allowlisted endpoints and validates IDs before fetch',async()=>{
 let calls=0;const fetcher=async()=>{calls++;throw Error('unused');};assert.equal((await handleServerApi(new Request('https://example.test/api/servers/list',{method:'POST'}),{fetcher})).status,405);assert.equal((await handleServerApi(new Request('https://example.test/api/servers/lookup?id=https://evil.test'),{fetcher})).status,400);assert.equal((await handleServerApi(new Request('https://example.test/api/servers/other'),{fetcher})).status,404);assert.equal(calls,0);
});
test('Upstream failures are 503, never a fake zero-player success',async()=>{
 const r=await handleServerApi(new Request('https://example.test/api/servers/overview'),{fetcher:async()=>new Response('{"response":{"result":0}}')});assert.equal(r.status,503);assert.equal((await r.json()).players,undefined);
});
test('Steam and missing-ID contracts produce explicit success/not-found states',async()=>{
 const r=await handleServerApi(new Request('https://example.test/api/servers/overview'),{fetcher:async()=>Response.json({response:{result:1,player_count:123}})});assert.equal((await r.json()).players,123);

 const n=await handleServerApi(new Request('https://example.test/api/servers/lookup?id=EU-0%206288'),{
   fetcher:async ()=>Response.json({known:false})
 });
 assert.deepEqual(await n.json(),{known:false,serverId:'EU-0 6288'});
});
test('overview uses only Steam even when Steam is unavailable', async()=>{
 const hosts=[];
 const res=await handleServerApi(new Request('https://example.test/api/servers/overview'),{
   fetcher:async url=>{hosts.push(new URL(url).hostname);return new Response(null,{status:503});}
 });
 assert.equal(res.status,503);
 assert.deepEqual(hosts,['api.steampowered.com']);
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
test('Long Unicode calendar labels fold without breaking UTF-8 or introducing properties',()=>{
 const c=calendar({...timerFromOpening(anchor),name:'我的服务器'.repeat(15)+'\rEND:VEVENT'},anchor);
 for(const line of c.split('\r\n'))assert.ok(Buffer.byteLength(line,'utf8')<=75);
 const unfolded=c.replace(/\r\n /g,'');assert.ok(unfolded.includes('我的服务器'.repeat(15)));assert.equal(c.split('\r\n').filter(l=>l==='END:VEVENT').length,1);
});
test('State ID search uses only the requested region and rejects future or expired times',async()=>{
 for(const [query,id] of [['US0-2385','US-0 2385'],['EU-0 2385','EU-0 2385']]) {
   const request=new Request('https://example.test/api/servers/lookup?id='+encodeURIComponent(query));
   const lookup=async value=>handleServerApi(request,{fetcher:async url=>{
     assert.equal(new URL(url).searchParams.get('id'),id);
     assert.equal(new URL(url).hostname,'robrunstatus.com');
     return Response.json(value);
   }});
   const row=(await (await lookup({known:true,id,opened_ms:Date.now()-DAY})).json()).row;
   assert.equal(row.serverId,id);
   assert.equal(row.wipeAt-row.startAt,LIFETIME);
   assert.equal((await (await lookup({known:true,id,opened_ms:Date.now()-LIFETIME})).json()).known,false);
   assert.equal((await (await lookup({known:true,id,raided:true,opened_ms:Date.now()-DAY})).json()).known,false);
   assert.equal((await lookup({known:true,id,opened_ms:Date.now()+DAY})).status,503);
   assert.equal((await lookup({known:true,id:'EU-0 7',opened_ms:Date.now()-DAY})).status,503);
   assert.equal((await lookup({known:true,opened_ms:Date.now()-DAY})).status,503);
   assert.equal((await lookup({})).status,503);
   assert.equal((await (await lookup({known:false})).json()).known,false);
 }
});
