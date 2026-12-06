import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
const json=path=>JSON.parse(readFileSync(new URL(path,import.meta.url),'utf8'));
const data=json('../src/data/barter.json');
const inventory=new Map(json('../src/data/tool-game-data.json').items.map(i=>[i.id,i]));
const output=file=>new URL('../dist/'+file,import.meta.url);
const html=readFileSync(output('barter/index.html'),'utf8');
const keys=new Set();
for(const offer of data.offers){
  assert(!keys.has(offer.key));keys.add(offer.key);
  assert(inventory.has(offer.output));
  for(const [id,n] of Object.entries(offer.inputs)){
    assert(inventory.has(id));assert(Number.isSafeInteger(n)&&n>0);
  }
  assert(html.includes('id="offer-'+offer.key+'"'));
}
assert.equal(data.offers.filter(o=>o.output==='decoder_2').length,2);
assert.deepEqual(data.offers.filter(o=>o.output.startsWith('vip_key')).map(o=>o.output).sort(),['vip_key_4','vip_key_5']);
const listed=new Set(Object.values(data.traders).flat());
assert.deepEqual(keys,listed,'Planner and reviewed trader lists differ');
const past=new Set(data.other.map(r=>r.output));
assert.equal(past.size,data.other.length);
for(const record of data.other){
  assert(inventory.has(record.output) && inventory.has(record.input));
  assert(!data.offers.some(o=>o.output===record.output));
  assert(html.includes('id="past-'+record.output+'"'));
}
for(const list of Object.values(data.traders))assert.equal(list.length,new Set(list).size);
for(const match of html.matchAll(/(?:href|src)="(\/[^"#?]*)(?:[?#][^"]*)?"/g)){
  const path=match[1].slice(1);
  if(path===''||path.startsWith('api/')) continue;
  assert(existsSync(output(path.endsWith('/')?path+'index.html':path))||existsSync(output(path+'/index.html')),path);
}
for(const path of ['tools','locations/art-gallery','locations/police-station','locations/looty-bay-bank','map/motel','items/drill_1']){
  assert.match(readFileSync(output(path+'/index.html'),'utf8'),/href="\/barter\//);
}
const included=readFileSync(output('sitemap.xml'),'utf8').includes('https://robrun.win/barter/');
assert.equal(included,!html.includes('name="robots" content="noindex"'),'Barter sitemap entry must follow the build indexing setting');
console.log('Barter data, static offers, linked pages, assets and sitemap passed.');
