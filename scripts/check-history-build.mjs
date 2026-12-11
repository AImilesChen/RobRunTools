import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {readItemArchive} from './item-archive.mjs';
import {hasQuote,historyAnchor} from '../src/lib/item-history.mjs';
import {itemRouteAliases} from '../src/lib/item-route-aliases.mjs';

const archive=readItemArchive(), latest=archive.at(-1);
const bySlug=new Map();
for(const snapshot of archive) {
  for(const record of snapshot.items) {
    const anchors=bySlug.get(record.slug) ?? new Set();
    if(hasQuote(record)) anchors.add(historyAnchor(record));
    bySlug.set(record.slug,anchors);
  }
}
const slugSet=new Set(latest.items.map(record=>record.slug));
const sitemap=readFileSync('dist/sitemap.xml','utf8');
const redirects=readFileSync('dist/_redirects','utf8');
const hub=readFileSync('dist/updates/changes/index.html','utf8');
assert.ok(hub.includes('data-latest-capture="'+latest.date+'"'),'Latest capture absent from change explorer');
let priced=0;
for(const slug of slugSet) {
  assert.match(slug,/^[\w-]+$/);
  const anchors=bySlug.get(slug);
  if(Object.hasOwn(itemRouteAliases,slug)) {
    const target=itemRouteAliases[slug];
    assert.equal(anchors.size,0,slug+' has archived prices that a redirect would hide');
    assert.ok(redirects.includes('/items/'+slug+'/ /items/'+target+'/ 301'),slug+' permanent redirect missing');
    assert.ok(!sitemap.includes('/items/'+slug+'/</loc>'),slug+' redirect remains in sitemap');
    assert.ok(sitemap.includes('/items/'+target+'/</loc>'),target+' missing from sitemap');
    continue;
  }
  const html=readFileSync(join('dist/items',slug,'index.html'),'utf8');
  assert.equal(html.includes('id="price-history"'),anchors.size>0,slug+' history visibility');
  for(const anchor of anchors) assert.ok(html.includes('id="'+anchor+'"'),slug+'#'+anchor);
  if(!anchors.size) assert.ok(!html.includes('href="#price-history"'),slug+' empty history link');
  if(anchors.size) priced++;
  assert.ok(sitemap.includes('/items/'+slug+'/</loc>'),slug+' missing from sitemap');
}
const itemPages=[...slugSet].filter(slug=>!Object.hasOwn(itemRouteAliases,slug)).length;
console.log('Validated history visibility and destinations on',itemPages,'item pages:',priced,'priced,',itemPages-priced,'without a quote.');
