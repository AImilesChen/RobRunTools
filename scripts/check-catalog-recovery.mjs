// Run after npm run build. Does not contact the deployed site.
import {readFileSync,existsSync} from 'node:fs';
import {strict as assert} from 'node:assert';
const root='https://robrun.win';
const read=path=>readFileSync(path,'utf8');
const urls=[...read('dist/sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]);
const names=new Set(),titles=new Map(),errors=[],boards=new Map(),counts={urls:urls.length,notes:0,decisions:0,quotes:0,links:0};
const file=path=>'dist'+path+(path.endsWith('/')?'index.html':'');
const check=(ok,what)=>{if(!ok)errors.push(what)};
for(const url of urls){
 const path=new URL(url).pathname,html=read(file(path));
 const canonical=html.match(/<link\b[^>]*rel="canonical"[^>]*>/g)??[];
 check(canonical.length===1&&canonical[0].includes('href="'+url+'"'),url+' canonical');
 check(!/<meta [^>]*noindex/i.test(html),url+' noindex');
 const title=html.match(/<title>(.*?)<\/title>/)?.[1];
 check(title&&!titles.has(title),url+' title '+titles.get(title));titles.set(title,url);
 check((html.match(/<h1\b/g)||[]).length===1,url+' h1');
 for(const ld of html.matchAll(/<script[^>]+type="application\/ld\+json"[^>]*>(.*?)<\/script>/gs))JSON.parse(ld[1]);
 if(!/^\/(items|rankings|map\/3d)\//.test(path))continue;
 if(/^\/items\/[^/]+\/$/.test(path)){
  const name=html.match(/<h1[^>]*>(.*?)<\/h1>/s)?.[1].replace(/<[^>]+>/g,'');
  check(name&&!names.has(name),path+' duplicate item heading');names.add(name);
 }
 check(!/<img [^>]*src="https:\/\/(?:robrun-wiki\.ru|robrungame\.app)\//.test(html),path+' retired art source');
 if(html.includes('class="weapon-sale-base"'))check(html.includes('Black Market buy reference')&&!html.includes('data-quote='),path+' weapon buy reference');
 if(html.includes('data-item-guide='))counts.notes++;
 if(html.includes('data-decision='))counts.decisions++;
 if(html.includes('data-quote='))counts.quotes++;
 if(/^\/rankings\/(item-value\/)?(page\/\d+\/)?$/.test(path))boards.set(path,[...html.split('<template data-rank-row-template')[0].matchAll(/<tr data-rank-row="([^"]+)"/g)].map(m=>m[1]));
 for(const [,href] of html.matchAll(/<a\s[^>]*?href="([^"]+)"/g)){
  const dest=new URL(href,url);if(dest.origin!==root)continue;
  counts.links++;
  check(existsSync(file(dest.pathname)),path+' -> '+href);
  if(href.startsWith('#')&&!href.includes('=')&&href!=='#')check(html.includes('id="'+href.slice(1)+'"'),path+' missing '+href);
 }
 for(const [,src] of html.matchAll(/<img\s[^>]*?src="(\/tool-art\/[^"]+)"/g))check(existsSync(file(src)),path+' image '+src);
}
const hub=[],items=[];
for(let i=1;i<=10;i++){
 const part=i===1?'':'page/'+i+'/';
 const a=boards.get('/rankings/'+part),b=boards.get('/rankings/item-value/'+part);
 check(a?.length&&b?.length&&a.join()!==b.join(),'rankings '+i);
 hub.push(...(a??[]));items.push(...(b??[]));
}
console.log(counts, 'ranking rows',hub.length,items.length,'issues',errors.length,errors.slice(0,15));
assert.equal(errors.length,0);assert.deepEqual(new Set(hub),new Set(items));assert.equal(new Set(hub).size,hub.length);
assert.ok(hub.length>=246&&counts.notes>=142&&counts.decisions>=288);
