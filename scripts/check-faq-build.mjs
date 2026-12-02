import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {faqQuestions,faqCategories,faqSources,faqQuickIds,faqHomeIds} from '../src/lib/faq-content.mjs';
import {saleEstimate} from '../src/lib/tool-engine.mjs';
const dist=path.resolve('dist'),html=fs.readFileSync(path.join(dist,'faq/index.html'),'utf8');
const local=url=>{const pathname=url.split(/[?#]/)[0];return path.join(dist,pathname.endsWith('/')?pathname+'index.html':path.extname(pathname)?pathname:pathname+'/index.html');};
const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);assert.equal(new Set(ids).size,ids.length,'Duplicate HTML IDs');
assert.equal((html.match(/<h1\b/g)||[]).length,1);assert.match(html,/<title>ROB RUN FAQ &amp; Help/);
assert.match(html,/<link[^>]+rel="canonical"[^>]+href="https:\/\/robrun\.win\/faq\/"/);
assert.ok(!html.includes('content="noindex"'));
const articles=[...html.matchAll(/<article\b[^>]*\bdata-faq-question="([^"]+)"[^>]*>/g)];assert.equal(articles.length,32);
for(const row of articles)assert.ok(!/\bhidden(?:\s|=|>)/.test(row[0]),'A public answer was hidden in the initial HTML');
assert.equal(new Set(articles.map(m=>m[1])).size,32);for(const q of faqQuestions){assert.ok(ids.includes(q.id));assert.ok(html.includes(q.question.replaceAll('&','&amp;')));for(const key of q.refs){assert.ok(faqSources[key]);assert.ok(html.includes(faqSources[key].href));}}
for(const category of faqCategories)assert.ok(ids.includes('topic-'+category.id));
for(const label of ['Four quick answers','Browse by question','Your questions, answered','Your next step','Choose the right support','Where these answers come from'])assert.ok(html.includes(label),label);
assert.ok(!/<details\b[^>]*class="faq/.test(html),'Answers must not all start collapsed');
const schema=JSON.parse(html.match(/<script\b[^>]*type="application\/ld\+json"[^>]*>(.*?)<\/script>/s)[1]);assert.ok(schema['@graph'].some(s=>s['@type']==='WebPage'));assert.ok(schema['@graph'].some(s=>s['@type']==='BreadcrumbList'));assert.ok(!schema['@graph'].some(s=>s['@type']==='FAQPage'));
const game=JSON.parse(fs.readFileSync('src/data/tool-game-data.json','utf8')),byId=new Map(game.items.map(i=>[i.id,i])),example=saleEstimate([{id:'gold_bar_1',qty:1}],byId,5,game.levels);
for(const n of [example.base,example.total])assert.ok(html.includes('$'+n.toLocaleString('en-US')),'Illustration differs from calculator');
const resources=[...new Set([...html.matchAll(/(?:src|href|action)="(\/[^"#]+)"/g)].map(m=>m[1].replaceAll('&amp;','&')))];
for(const url of resources)assert.ok(fs.existsSync(local(url)),'Missing local reference: '+url);
for(const m of html.matchAll(/href="#([^"]+)"/g))assert.ok(ids.includes(m[1]),'Broken fragment: '+m[1]);
const home=fs.readFileSync(path.join(dist,'index.html'),'utf8');for(const id of faqHomeIds)assert.ok(home.includes('/faq/#'+id),'Homepage not connected to shared FAQ: '+id);
const search=fs.readFileSync(path.join(dist,'search/index.html'),'utf8');const scripts=[...search.matchAll(/<script\b[^>]*src="(\/[^\"]+\.js)"/g)].map(m=>m[1]);
// Vite may place the search index in a shared ESM chunk used by the header.
const visited = new Set();
function includesFaqGroup(url) {
  if (visited.has(url)) return false;
  visited.add(url);
  const code = fs.readFileSync(local(url), 'utf8');
  if (code.includes('FAQ answers')) return true;
  const imports = code.matchAll(/(?:from\s*|import\s*(?:\(\s*)?)["'](\.[^"']*\.js)["']/g);
  return [...imports].some(([,specifier]) => includesFaqGroup(path.posix.join(path.posix.dirname(url), specifier)));
}
assert.ok(scripts.some(includesFaqGroup), 'Global search is missing FAQ group');
const sitemap=fs.readFileSync(path.join(dist,'sitemap.xml'),'utf8');assert.ok(sitemap.includes('https://robrun.win/faq/'));assert.ok(!sitemap.includes('/faq/?'));
const checks={html:'passed',questions:articles.length,topics:faqCategories.length,quickAnswers:faqQuickIds.length,initialAnswers:'all 32 visible in static HTML',copyableIds:'32 stable question anchors',linksAndArt:'all local targets exist',priceIllustration:{base:example.base,saleAt5:example.total,uses:'shared saleEstimate'},seo:'canonical, WebPage, BreadcrumbList and sitemap checked',homepage:'shared FAQ records',globalSearch:'FAQ answers group included',browser:'not verified'};
if(process.argv.includes('--http')){
 const urls=[...new Set(['/faq/','/faq/?q=wipe','/faq/?topic=site','/faq/?q=weapons&topic=technical#saved-data','/search/?q=wipe','/','/tools/sale-calculator/','/dashboard/',...resources.filter(p=>p.startsWith('/_astro/')||p.startsWith('/tool-art/'))])];
 const results=[];for(let i=0;i<urls.length;i+=16){results.push(...await Promise.all(urls.slice(i,i+16).map(async url=>{const response=await fetch('http://127.0.0.1:4440'+url);assert.equal(response.status,200,url);if(url==='/faq/')assert.equal((await response.text()).match(/data-faq-question="/g)?.length,32);return {url,status:response.status};})));}
 checks.http={requests:results.length,status:'all 200'};
}
fs.mkdirSync('docs/faq-implementation-2026-11-30',{recursive:true});fs.writeFileSync('docs/faq-implementation-2026-11-30/build-checks.json',JSON.stringify(checks,null,2));console.log(JSON.stringify(checks,null,2));
