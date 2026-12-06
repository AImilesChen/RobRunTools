import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {exportJWK, generateKeyPair, SignJWT} from 'jose';
import {onRequest as admin} from '../functions/admin/index.js';
import {onRequest as submit} from '../functions/api/feedback.js';
import {analyticsView} from '../cloudflare/feedback/analytics.mjs';
import {exportPKCS8} from 'jose';

test('private inbox checks identity, escapes content and persists triage; public retries are idempotent',async t=>{
  const sqlite = new DatabaseSync(':memory:');
  t.after(()=>sqlite.close());
  sqlite.exec(readFileSync(new URL('../cloudflare/feedback/schema.sql',import.meta.url),'utf8'));
  function statement(sql,params=[]) {
    return {bind:(...args)=>statement(sql,args),run:()=>sqlite.prepare(sql).run(...params),all:()=>({results:sqlite.prepare(sql).all(...params)})};
  }
  const db={prepare:statement,batch:queries=>queries.map(q=>q.all())};
  const issuer='https://test-only.cloudflareaccess.com';
  const env={FEEDBACK_DB:db,FEEDBACK_ADMIN_EMAIL:'manager@example.test',FEEDBACK_ACCESS_AUD:'test-aud',FEEDBACK_ACCESS_ISSUER:issuer,FEEDBACK_RATE_SECRET:'local-test'};
  const {privateKey,publicKey}=await generateKeyPair('RS256');
  const jwk={...await exportJWK(publicKey),kid:'qa',alg:'RS256'};
  t.mock.method(globalThis,'fetch',async url=>{assert.equal(String(url),issuer+'/cdn-cgi/access/certs');return Response.json({keys:[jwk]});});
  const sign = email=>new SignJWT({email}).setProtectedHeader({alg:'RS256',kid:'qa'}).setIssuer(issuer).setSubject('qa-user').setAudience('test-aud').setExpirationTime('5m').sign(privateKey);
  const origin='https://site.example';
  const open=(token,extra={},query='')=>admin({env,request:new Request(origin+'/admin/'+query,{...extra,headers:{'Cf-Access-Jwt-Assertion':token,...extra.headers}})});
  assert.equal((await open('')).status,403);
  assert.equal((await open(await sign('other@example.test'),{},'?view=analytics')).status,403);
  const data={id:crypto.randomUUID(),category:'bug',message:'UI <b>check</b>',email:'',path:'/tools/'};
  const send=(id)=>submit({env,request:new Request(origin+'/api/feedback',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({...data,id})})});
  assert.equal((await send(data.id)).status,200);
  assert.equal((await send(data.id)).status,200);
  const token=await sign(env.FEEDBACK_ADMIN_EMAIL);
  const html=await (await open(token)).text();
  assert.match(html,/待处理（1）/);assert.match(html,/&lt;b&gt;/);
  const post={method:'POST',headers:{Origin:origin},body:new URLSearchParams({id:'1',status:'done'})};
  assert.equal((await open(token,{...post,headers:{Origin:'https://other.example'}})).status,403);
  assert.equal((await open(token,post)).status,303);
  assert.match(await (await open(token,{},'?status=done')).text(),/移回待处理/);
  assert.match(await (await open(token,{},'?view=analytics')).text(),/待设置 GA4/);
  for(let i=0;i<5;i++) assert.equal((await send(crypto.randomUUID())).status,200);
  assert.equal((await send(crypto.randomUUID())).status,429);
});

test('Google reports show durations, traffic sources, countries and search results from their own provider',async t=>{
  const {privateKey}=await generateKeyPair('RS256',{extractable:true});
  const env={GOOGLE_REPORT_CLIENT_EMAIL:'qa@example.test',GOOGLE_REPORT_PRIVATE_KEY:await exportPKCS8(privateKey),GA4_PROPERTY_ID:'123'};
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    if(url.includes('oauth2')) return Response.json({access_token:'test'});
    const body=JSON.parse(options.body);
    if(url.includes('analyticsdata')) {
      assert.equal(body.requests.length,5);assert.equal(body.requests[0].dimensionFilter.filter.stringFilter.value,'robrun.win');
      const reports=['20261201','Germany','Organic Search','',''].map(value=>({rows:[{dimensionValues:[{value}],metricValues:['5','7','300','4'].map(value=>({value}))}]}));
      return Response.json({reports});
    }
    assert.equal(body.dataState,'final');
    return Response.json({rows:[{keys:[{query:'example <query>',page:'https://robrun.win/items/',date:body.startDate}[body.dimensions[0]]],clicks:2,impressions:50,ctr:.04,position:3}]});
  });
  const html=await analyticsView(env,7);
  for(const text of ['1 分 15 秒','Germany','Organic Search','example &lt;query&gt;','4%','上一周期']) assert.ok(html.includes(text),text);
});
