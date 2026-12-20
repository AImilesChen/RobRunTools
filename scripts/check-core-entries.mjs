import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {saleEstimate} from '../src/lib/tool-engine.mjs';

const read = file => readFileSync(new URL('../'+file,import.meta.url),'utf8');
const origin='https://robrun.win';
const sitemap=read('dist/sitemap.xml');
const paths=['/','/map/','/servers/','/tools/','/tools/sale-calculator/'];
assert.ok(read('dist/robots.txt').includes('Sitemap: '+origin+'/sitemap.xml'));
const htmlFor=path=>read('dist'+path+'index.html');
const seen=new Set();
for(const path of paths){
  const html=htmlFor(path);
  assert.ok(sitemap.includes('<loc>'+origin+path+'</loc>'),path);
  assert.ok(html.includes('rel="canonical" href="'+origin+path+'"'),path);
  assert.doesNotMatch(html,/<meta[^>]+noindex/i);
  assert.equal(html.match(/<h1\b/g)?.length,1,path);
  const title=html.match(/<title>(.+?)<\/title>/)[1];
  assert.ok(title && !seen.has(title),path);
  seen.add(title);
  assert.match(html,/<meta name="description" content="[^"]+"/);
  const data=[...html.matchAll(/<script type="application\/ld\+json"[^>]*>(.*?)<\/script>/gs)].map(x=>JSON.parse(x[1]));
  const links=[...html.matchAll(/<(?:a|img|script|link)\b[^>]*?\s(?:src|href)="([^"]+)"/g)].map(m=>new URL(m[1],origin+path));
  for(const url of links){
    if(url.origin!==origin)continue;
    if(url.pathname==='/api/servers/overview'){
      assert.ok(existsSync(new URL('../functions/api/servers/[action].js',import.meta.url)));
      continue;
    }
    const target='dist'+url.pathname+(url.pathname.endsWith('/')?'index.html':'');
    assert.ok(existsSync(new URL('../'+target,import.meta.url)),path+' → '+url.pathname);
    if(url.hash && !url.hash.includes('=') && target.endsWith('.html')){
      assert.ok(read(target).includes('id="'+url.hash.slice(1)+'"'),path+' → '+url.pathname+url.hash);
    }
  }
  if(path==='/tools/'){
    const list=data.find(s=>s['@type']==='CollectionPage').mainEntity.itemListElement;
    assert.equal(list.length,14);
    assert.equal(new Set(list.map(p=>p.url)).size,list.length);
    assert.equal(html.match(/data-tool-category=/g)?.length,list.length);
    for(const tool of list)assert.ok(links.some(l=>l.href===tool.url),tool.url);
  }
  console.log(path,title,links.length,'references');
}
const {items,levels}=JSON.parse(read('src/data/tool-game-data.json'));
const byId=new Map(items.map(i=>[i.id,i]));
const sale=htmlFor('/tools/sale-calculator/');
for(const {level} of levels){
  const result=saleEstimate([{id:'gold_bar_1',qty:1},{id:'bank_cash_bag',qty:1}],byId,level,levels);
  const row=sale.split('data-rate-row="'+level+'"')[1].split('</tr>')[0];
  for(const [key,value] of Object.entries({goods:result.channels.goods.total,cargo:result.channels.cargo.total,total:result.total})){
    assert.ok(row.includes('data-compare="'+key+'" data-example="$'+value.toLocaleString('en-US')+'"'),key+' at level '+level);
  }
}
console.log('Validated five entry pages, directory links and level payouts.');
