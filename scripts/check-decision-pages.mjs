// Run after the static build. No account, analytics calls or remote services required.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildWeaponCatalog} from '../src/lib/weapon-catalog-model.mjs';
import {decodeWorkspace} from '../src/lib/workspace-state.mjs';

const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8');
const page=path=>read('dist'+path+'index.html');
const data=JSON.parse(read('src/data/tool-game-data.json'));
const projects=JSON.parse(read('src/data/base-projects.json'));
const weapons=buildWeaponCatalog(data.weapons,data.items);
const gunMap=new Map(weapons.map(w=>[w.id,w]));
const routes=[...read('dist/sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>new URL(m[1]).pathname);
const index=new Set(routes);
const links=s=>[...s.matchAll(/href="([^"]+)"/g)].map(m=>new URL(m[1].replace(/&(amp|#38);/g,'&'),'https://robrun.win'));
for(const w of weapons){
 const html=page(w.url);
 const start=html.indexOf('data-weapon-choice="'+w.id+'"');
 assert(start>0&&start<html.indexOf('id="price-history"'),w.id);
 const block=html.slice(start,html.indexOf('</section>',start));
 const pair=links(block).find(x=>x.pathname==='/tools/weapon-compare/');
 const ids=decodeWorkspace(pair.searchParams.get('plan2'),'weapons',gunMap,s=>s).entries.map(r=>r.id);
 assert.equal(ids[0],w.id);
 assert.equal(ids.length,2);
 const models=weapons.filter(v=>v.family===w.family);
 assert.equal((block.match(/<tbody>[\s\S]*?<\/tbody>/)?.[0].match(/<tr\b/g)||[]).length,Math.max(2,models.length));
 for(const v of models){
  assert.equal(v.dps,w.dps);
  assert.equal(v.buyPrice,w.buyPrice);
  assert.equal(v.shot,w.shot);
  if(v!==w)assert(links(block).some(l=>l.pathname===v.url),v.id);
 }
 assert(html.includes('/tools/weapon-compare/?add='+w.id));
 assert(html.includes('/tools/inventory/?add='+w.id));
}
const offers=JSON.parse(read('src/data/barter.json')).offers;
const variants=data.items.filter(v=>/^(action_camera_[123]_full|picture_(fake_1|tube_[23])|cargo_manifest_[123]_full|bush_drugs_[23])$/.test(v.id));
assert.equal(variants.length,11);
for(const v of variants){
 const html=page('/items/'+v.id+'/');
 assert(html.includes('data-variant-choice="'+v.id+'"'),v.id);
 assert(html.includes('data-id="'+v.id+'"'));
 const urls=links(html);
 if(v.id.startsWith('action_camera_')){
  const matches=offers.filter(o=>Object.hasOwn(o.inputs,v.id));
  assert.equal(matches.length,v.id==='action_camera_2_full'?2:0);
  assert(urls.some(l=>l.pathname==='/barter/'&&l.searchParams.get('have')===v.id));
  for(const o of matches)assert(urls.some(l=>l.searchParams.get('trade')===o.key));
 }else{
  assert(urls.some(l=>l.pathname==='/tools/sale-calculator/'&&l.searchParams.get('add')===v.id&&+l.searchParams.get('qty')===v.stack),v.id);
 }
 if(v.id.startsWith('bush_drugs'))assert(urls.some(l=>l.pathname==='/production/'&&l.searchParams.get('target')===v.id));
}
const exceptions=['wall_1','home_1','home_3','plot_sale_2','plot_sale_3'];
let advice=0, budgets=0;
for(const p of projects){
 const path=p.item||'/base-building/'+p.id+'/';
 const html=page(path);
 if(!html.includes('data-project-choice='))continue;
 assert(html.includes('data-project-choice="'+p.id+'"'));
 advice++;
 const hasBudget=/<input\b[^>]*\bdata-studied\b/.test(html);
 assert.equal(hasBudget,!exceptions.includes(p.id),path);
 if(hasBudget)budgets++;
}
assert.equal(advice,62);
assert.equal(budgets,57);
const descriptions=new Set();
for(const path of routes.filter(u=>/^\/(guides|weapons)\/(page\/\d+\/)?$/.test(u))){
 const desc=page(path).match(/<meta name="description" content="([^"]+)"/)[1];
 assert(!descriptions.has(desc),path);
 descriptions.add(desc);
}
assert.equal(descriptions.size,8);
for(const mark of [1,2]){
 const html=page('/items/mc10_m'+mark+'/');
 assert.match(html,/Mk1 and Mk2 both aim in 0\.25 s and hold 20 rounds/);
}
for(const path of routes.filter(u=>/^\/(guides|weapons|rankings\/(?:value-per-slot|weapons))\/page\/\d+\/$/.test(u))){
 const [,base,n]=path.match(/^(.*\/)page\/(\d+)\/$/);
 const prev=n==='2'?base:base+'page/'+(Number(n)-1)+'/';
 const next=base+'page/'+(Number(n)+1)+'/';
 const paths=links(page(path)).map(l=>l.pathname);
 assert(paths.includes(prev),path+' previous');
 assert.equal(paths.includes(next),index.has(next),path+' next');
}
console.log({weapons:weapons.length,variants:variants.length,advice,budgets,distinctDescriptions:descriptions.size});
