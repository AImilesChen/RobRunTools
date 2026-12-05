import assert from 'node:assert/strict';
import {readFileSync,existsSync,writeFileSync} from 'node:fs';
import {parse} from 'parse5';
import {locationProfiles} from '../src/lib/location-profiles.mjs';
const base=new URL('../',import.meta.url),read=p=>readFileSync(new URL(p,base),'utf8');
const children=n=>n.childNodes||[],all=(n,p)=>[...(p(n)?[n]:[]),...children(n).flatMap(c=>all(c,p))];
const attr=(n,k)=>n.attrs?.find(a=>a.name===k)?.value;
const text=n=>n.nodeName==='#text'?n.value:children(n).map(text).join('');
const report=[];
for(const [slug,profile] of Object.entries(locationProfiles)){
 const path='/locations/'+slug+'/',html=read('dist'+path+'index.html'),doc=parse(html);
 const h1=all(doc,n=>n.tagName==='h1');assert.equal(h1.length,1);assert.ok(text(h1[0]).trim());
 const canonical=all(doc,n=>n.tagName==='link'&&attr(n,'rel')==='canonical')[0];assert.equal(attr(canonical,'href'),'https://robrun.win'+path);
 assert.ok(!all(doc,n=>n.tagName==='meta'&&attr(n,'name')==='robots').some(n=>attr(n,'content').includes('noindex')));
 assert.ok(read('dist/sitemap.xml').includes('https://robrun.win'+path));
 const ids=all(doc,n=>attr(n,'id')).map(n=>attr(n,'id'));assert.equal(ids.length,new Set(ids).size);
 for(const id of ['related-items','access','where','activity','records','plan','faq','continue','profile-sources'])assert.ok(ids.includes(id),id);
 const json=all(doc,n=>n.tagName==='script'&&attr(n,'type')==='application/ld+json').flatMap(n=>JSON.parse(text(n)));
 assert.ok(json.some(s=>s['@type']==='BreadcrumbList'));
 assert.deepEqual(json.find(s=>s['@type']==='FAQPage').mainEntity.map(q=>q.name),profile.faqs.map(q=>q.q));
 const data=JSON.parse(text(all(doc,n=>n.tagName==='script'&&attr(n,'id')==='location-profile-data')[0]));
 assert.equal(data.slug,slug);assert.ok(data.items.every(Boolean));
 for(const img of all(doc,n=>n.tagName==='img')){const src=attr(img,'src');assert.ok(attr(img,'alt')!==undefined);if(src?.startsWith('/'))assert.ok(existsSync(new URL('dist'+src,base)),src);}
 for(const a of all(doc,n=>n.tagName==='a')){const href=attr(a,'href');if(!href)continue;if(href.startsWith('#'))assert.ok(ids.includes(decodeURIComponent(href.slice(1))),href);else if(href.startsWith('/')){const route=href.split(/[?#]/)[0];assert.ok(existsSync(new URL('dist'+route+(route.endsWith('/')?'index.html':'/index.html'),base)),href);}}
 assert.equal(all(doc,n=>attr(n,'data-loot-row')).length,profile.loot.length);
 assert.equal(all(doc,n=>attr(n,'data-kit-toggle')).length,profile.kit.length);
 const levels = {
  'looty-bay-bank': [['upper','Ground level'],['lower','Lower level']],
  'grand-hotel': [['lower','Ground level'],['upper','Upper level']],
 }[slug] || [];
 const panels=all(doc,n=>attr(n,'data-floor-panel')!==undefined);
 assert.deepEqual(panels.map(panel=>attr(panel,'id')),levels.map(([key])=>'floor-'+key));
 for(const [i,[key,label]] of levels.entries()){
  const tab=all(doc,n=>n.tagName==='a'&&attr(n,'href')==='#floor-'+key)[0];
  assert.equal(text(tab),label);
  assert.equal(text(all(panels[i],n=>n.tagName==='h3')[0]),label);
  assert.ok(attr(all(panels[i],n=>n.tagName==='img')[0],'src').includes(slug+'-'+key));
 }
 report.push({path,h1:text(h1[0]),rewardCount:profile.loot.length,toolCount:profile.kit.length,payloadBytes:Buffer.byteLength(JSON.stringify(data)),canonical:true,faqSchema:true,localLinks:true,localImages:true});
}
writeFileSync(new URL('docs/location-detail-implementation-2026-12-01/build-checks.json',base),JSON.stringify(report,null,2));
console.log('Verified all four location pages: sections, canonical, sitemap, FAQ schema, images, links and profile payloads.');
