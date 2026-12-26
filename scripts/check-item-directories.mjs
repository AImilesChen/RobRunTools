// Run after astro build. Check the raw response before any browser filtering.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {catalogVariants} from '../src/lib/item-history.mjs';
import {itemRouteAliases} from '../src/lib/item-route-aliases.mjs';

const read = file => readFileSync(file, 'utf8');
const catalog = JSON.parse(read('src/data/items.json'));
const tools = JSON.parse(read('src/data/tool-game-data.json'));
const variants = catalogVariants(catalog, tools.items);
const sitemap = read('dist/sitemap.xml');
const all = (html, regex) => [...html.matchAll(regex)].map(m => m[1]);
const origin = 'https://robrun.win';

for (const slug of ['valuables','cargo','vehicles']) {
  const path = '/items/category/'+slug+'/';
  const html = read('dist'+path+'index.html');
  const main = html.match(/<main\b[^>]*data-directory="[^"]+"[^>]*>(.*?)<\/main>/s)?.[1];
  assert.ok(main, path);
  assert.ok(sitemap.includes('<loc>'+origin+path+'</loc>'));
  assert.deepEqual(all(html, /<link\b[^>]*rel="canonical"[^>]*href="([^"]+)"/g), [origin+path]);
  assert.doesNotMatch(html, /<meta\b[^>]*noindex/i);
  assert.equal(all(html, /<h1\b/g).length, 1);
  const entries = catalog.filter(i => i.category === slug && !Object.hasOwn(itemRouteAliases,i.slug));
  if (slug === 'valuables') {
    entries.push(...variants.map(v => ({id:v.id, slug:v.id})));
  }
  const ids = all(main, /data-entry="([^"]+)"/g);
  assert.deepEqual(ids.sort(), entries.map(i=>i.id).sort(), path+' all records');
  for (const {slug:item} of entries) {
    assert.ok(main.includes('href="/items/'+item+'/"'), item+' SSR link');
  }
  assert.doesNotMatch(main, /NaN|undefined|\$null/);
  assert.ok(main.includes('href="/items/?category='+slug+'"'));
  for (const href of all(main, /href="([^"]+)"/g)) {
    if (href.startsWith('#')) assert.ok(main.includes('id="'+href.slice(1)+'"'), href);
  }
  if (slug === 'valuables') {
    assert.equal(all(main, /class="save"/g).length, ids.length);
    assert.match(main, /set=special-07#collection-workbench/);
    assert.match(main, /have=action_camera_2_full/);
    assert.match(main, /want=drill_1/);
    const available = new Set(tools.items.filter(t=>t.sellable && t.available!==false).map(t=>t.id));
    for (const id of all(main, /sale-calculator\/\?add=([^&"]+)/g)) {
      assert.ok(available.has(id), id+' invalid sale target');
    }
  }
  if (slug === 'cargo') {
    const rates=all(main, /data-rates="([^"]+)"/g);
    for (const offer of rates) assert.equal(offer.split('|').length,tools.levels.length);
    assert.ok(rates.includes('$100,000|$105,000|$110,000|$115,000|$125,000'));
    assert.ok(rates.includes('$4,000|$4,400|$4,800|$5,400|$6,000'));
    assert.match(main, /\$375,000/);
    const pins=all(main, /#point=([^&"]+)/g);
    assert.equal(new Set(pins).size,6);
    for (const pin of new Set(pins)) assert.equal(pins.filter(p=>p===pin).length,2);
  }
  if (slug === 'vehicles') {
    assert.match(main, /data-entry="longhorn_van"[^>]*data-cells="48" data-cargo="6"/);
    assert.match(main, /\$4,750,000/);
    assert.match(main, /vehicle-calculator\/\?car=royal_j/);
    assert.ok(main.includes('/rankings/vehicles/'));
  }
  console.log(path, ids.length, 'records, links and examples validated');
}
