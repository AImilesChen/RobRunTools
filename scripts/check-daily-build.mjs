import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {dailyItems,dailyQuestions} from '../src/lib/daily-model.mjs';
const root=path.resolve('dist'),html=fs.readFileSync(path.join(root,'daily/index.html'),'utf8');
const localFile=url=>{const pathname=url.split(/[?#]/)[0];return path.join(root,pathname.endsWith('/')?pathname+'index.html':path.extname(pathname)?pathname:pathname+'/index.html');};
assert.equal((html.match(/<h1\b/g)||[]).length,1);
const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);assert.equal(new Set(ids).size,ids.length,'HTML IDs must be unique');
assert.match(html,/<link[^>]+rel="canonical"[^>]+href="https:\/\/robrun\.win\/daily\/"/);
assert.match(html,/<meta[^>]+name="description"[^>]+content="[^"]{90,}"/);
assert.match(html,/<title>ROB RUN Daily Challenge/);
assert.match(html,/When does it reset\?/);assert.match(html,/What keeps my streak going\?/);assert.match(html,/00:00 UTC/);
for(const label of ['Guess today’s loot','Your guesses','Today’s result','Your record','Keep your daily run going','Your recent challenges','How to play','Daily Challenge: common questions'])assert.ok(html.includes(label),'Missing first-visit content region: '+label);
assert.ok(html.includes('data-daily-history')&&html.includes('data-daily-result'),'First-visit history and result must not depend on a completed game');
const ld=JSON.parse(html.match(/<script\b[^>]*type="application\/ld\+json"[^>]*>(.*?)<\/script>/s)[1]);assert.equal(ld['@type'],'WebPage');assert.equal(ld.url,'https://robrun.win/daily/');
const links=JSON.parse(html.match(/<script\b[^>]*id="daily-links"[^>]*>(.*?)<\/script>/s)[1]);
for(const item of dailyItems){assert.ok(fs.existsSync(localFile(item.art)),'Missing game art: '+item.art);if(links[item.id])assert.ok(fs.existsSync(localFile(links[item.id].url)),'Missing item detail: '+links[item.id].url);}
for(const q of dailyQuestions){assert.ok(fs.existsSync(localFile(q.art)),'Missing quiz art: '+q.art);assert.ok(fs.existsSync(localFile(q.source)),'Missing quiz reference: '+q.source);}
const resources=[...html.matchAll(/(?:src|href)="(\/[^"#]+)"/g)].map(m=>m[1]);
for(const url of resources)assert.ok(fs.existsSync(localFile(url)),'Missing page resource or internal link: '+url);
const sitemap=fs.readFileSync(path.join(root,'sitemap.xml'),'utf8');assert.ok(sitemap.includes('https://robrun.win/daily/'));assert.ok(!sitemap.includes('preview='));
const checks={html:'passed',firstVisitRegions:'all eight present in server HTML',uniqueIds:ids.length,items:dailyItems.length,questions:dailyQuestions.length,gameArt:'all present',quizReferences:'all present',canonical:ld.url,sitemap:'Daily included, no preview URLs',screenshots:'not captured'};
if(process.argv.includes('--http')){
 const base='http://127.0.0.1:4440',urls=[...new Set(['/daily/','/daily/?preview=design','/daily/?preview=quiz','/daily/?preview=quiz-result','/daily/?preview=empty','/dashboard/','/robots.txt','/sitemap.xml',...resources.filter(p=>p.startsWith('/_astro/')||p.startsWith('/tool-art/')), ...dailyItems.map(i=>i.art)])];
 const results=[];
 for(let i=0;i<urls.length;i+=20){const rows=await Promise.all(urls.slice(i,i+20).map(async url=>{const r=await fetch(base+url);assert.equal(r.status,200,url);if(url==='/daily/')assert.match(await r.text(),/Guess today’s loot/);return {url,status:r.status};}));results.push(...rows);}
 checks.http={base,total:results.length,status:'all 200'};
}
fs.mkdirSync('docs/daily-implementation-2026-11-30',{recursive:true});
fs.writeFileSync('docs/daily-implementation-2026-11-30/build-checks.json',JSON.stringify(checks,null,2));console.log(JSON.stringify(checks,null,2));
