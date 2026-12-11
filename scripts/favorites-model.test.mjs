import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {cleanFavoriteIds,normalizeFavoriteDates,parseFavoriteBackup,favoriteBackup,filterFavorites,favoriteToolPlan,canPackFavorite} from '../src/lib/favorites-model.mjs';
import {cleanHistory} from '../src/lib/recent-history.mjs';
const data=JSON.parse(fs.readFileSync(new URL('../src/data/tool-game-data.json',import.meta.url))),items=new Map(data.items.map(i=>[i.id,i])),weapons=new Map(data.weapons.map(i=>[i.id,i]));
const records=new Map(data.items.map(i=>[i.id,{...i,toolId:i.id,weaponId:weapons.has(i.id)?i.id:null}]));
test('backups accept the old array, merge without losing stale IDs, and reject invalid or oversized records',()=>{
 const r=parseFavoriteBackup(favoriteBackup(['gold_bar_1','stale-item','gold_bar_1']),['ring_7','gold_bar_1'],new Set(['ring_7','gold_bar_1']));
 assert.deepEqual(r.merged,['ring_7','gold_bar_1','stale-item']);assert.equal(r.duplicates,1);assert.deepEqual(r.unknown,['stale-item']);
 assert.deepEqual(parseFavoriteBackup('["ring_7"]',[],new Set()).added,['ring_7']);
 for(const text of ['{bad','{"version":2,"kind":"robrun-favorites","ids":[]}','{"version":1,"kind":"other","ids":[]}','[7]','["'+('x'.repeat(161))+'"]',' '.repeat(200001)])assert.throws(()=>parseFavoriteBackup(text));
 assert.throws(()=>cleanFavoriteIds(Array.from({length:2001},(_,i)=>String(i))));
});
test('retired reactor URLs keep saved items, dates and recent views on the matching tier',()=>{
 const old='table_cargo_production_workbench_1', canonical='item_cargo_production_workbench_1';
 const earlier='2026-12-01T12:00:00Z', later='2026-12-05T12:00:00Z';
 assert.deepEqual(cleanFavoriteIds([old,canonical,'table_cargo_production_workbench_2','unrelated']),[canonical,'item_cargo_production_workbench_2','unrelated']);
 assert.deepEqual(normalizeFavoriteDates([[old,later],[canonical,earlier]]),{[canonical]:later});
 assert.deepEqual(cleanHistory([{kind:'item',id:old,at:20},{kind:'item',id:canonical,at:10}]),[{kind:'item',id:canonical,at:20}]);
});
test('filters search the saved full set; missing prices sort last and old dates are not invented',()=>{
 const rows=[{id:'a',name:'Unknown',group:'Gear',rarity:'common',sellBase:null,perCell:null},{id:'b',name:'Gold Bar',group:'Loot',rarity:'legendary',sellBase:52000,perCell:26000},{id:'c',name:'WISH Ring',group:'Loot',rarity:'exotic',sellBase:320616,perCell:320616}];
 assert.deepEqual(filterFavorites(rows,{sort:'sale'}).map(i=>i.id),['c','b','a']);assert.equal(filterFavorites(rows,{q:'gold',category:'Loot',rarity:'legendary'}).length,1);assert.equal(filterFavorites(rows,{q:'missing'}).length,0);
 assert.deepEqual(filterFavorites(rows,{sort:'recent'},{a:'2026-11-29T12:00:00Z'}).map(i=>i.id),['a','b','c']);
});
test('sale and bag plans preserve actual quantity and stack space, using the shared model',()=>{
 const entries=[{id:'gold_bar_1',qty:4},{id:'ring_7',qty:1}],r=favoriteToolPlan(entries,records,items,weapons,data.levels,'sale');
 assert.equal(r.estimate.total,528616);assert.equal(r.estimate.cells,3);assert.equal(favoriteToolPlan(entries,records,items,weapons,data.levels,'sale',5).estimate.total,792924);
 const bag=favoriteToolPlan(entries,records,items,weapons,data.levels,'inventory');assert.equal(bag.plan.settings.container,'no-bag');assert.deepEqual(bag.plan.entries,entries);assert.deepEqual(bag.plan.placements,[]);
 for(const qty of [0,-1,1.5,1000001,NaN])assert.throws(()=>favoriteToolPlan([{id:'gold_bar_1',qty}],records,items,weapons,data.levels,'sale'));
});
test('cargo, property, missing mappings and unavailable records are reported rather than sent to a personal bag',()=>{
 const cargo=data.items.find(i=>i.channel==='cargo'),car=data.items.find(i=>i.category==='Car'),building=data.items.find(i=>i.category==='MainBuilding');
 assert.equal(canPackFavorite(car),false);assert.equal(canPackFavorite(building),false);assert.equal(canPackFavorite(cargo),false);
 const r=favoriteToolPlan([{id:cargo.id,qty:1},{id:car.id,qty:1},{id:'unknown',qty:1},{id:'gold_bar_1',qty:1}],records,items,weapons,data.levels,'inventory');assert.equal(r.skipped.length,3);assert.deepEqual(r.accepted,[{id:'gold_bar_1',qty:1}]);
 assert.equal(favoriteToolPlan([{id:'unknown',qty:1}],records,items,weapons,data.levels,'sale').url,null);
});
test('weapon comparisons require 2–4 distinct mapped weapons with unit quantities',()=>{
 const pair=[{id:'cb45_m1',qty:1},{id:'rc556_m1',qty:1}];assert.equal(favoriteToolPlan(pair,records,items,weapons,data.levels,'weapons').plan.settings.mode,'combat');
 assert.equal(favoriteToolPlan(pair.slice(0,1),records,items,weapons,data.levels,'weapons').url,null);
 assert.equal(favoriteToolPlan([...weapons.keys()].slice(0,5).map(id=>({id,qty:1})),records,items,weapons,data.levels,'weapons').url,null);
 const alias=new Map(records);alias.set('alias',{name:'alias',weaponId:'cb45_m1'});const r=favoriteToolPlan([{id:'cb45_m1',qty:1},{id:'alias',qty:1}],alias,items,weapons,data.levels,'weapons');assert.equal(r.accepted.length,1);assert.equal(r.skipped.length,1);assert.equal(r.url,null);
});
