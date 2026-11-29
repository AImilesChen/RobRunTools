import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildLootRankings,rankItems,priceAt,changeRankingSelection,rankingPlan,rankingPageUrl} from '../src/lib/ranking-model.mjs';
import {buildWeaponCatalog} from '../src/lib/weapon-catalog-model.mjs';
import {saleEstimate} from '../src/lib/tool-engine.mjs';
import {cleanWorkspace} from '../src/lib/workspace-state.mjs';
const data=JSON.parse(readFileSync(new URL('../src/data/tool-game-data.json',import.meta.url))),old=JSON.parse(readFileSync(new URL('../src/data/items.json',import.meta.url)));
const loot=buildLootRankings(data.items,old),byId=new Map(loot.map(i=>[i.id,i]));
const state={q:'',category:'all',rarity:'all',size:'all',stackable:false,favorites:false,level:1,stackMode:'single',sort:'sale',dir:'desc',mk:'all'};
test('eligible loot has real stable references, excludes vehicle/property/cargo/cash records',()=>{
 assert.equal(loot.length,246);assert.equal(new Set(loot.map(i=>i.id)).size,246);assert.equal(loot.filter(i=>!i.catalogId).length,12);assert.ok(loot.every(i=>i.url.startsWith('/items/')&&i.area>0));
 for(const id of ['buletti_soltempra','romanov_r8','cash_1'])assert.ok(!byId.has(id));assert.ok(byId.has('yacht_key_1'));assert.equal(byId.get('action_camera_3_full').url,'/items/action_camera_3_full/');
});
test('per-item and stack potentials differ, sale rounding matches existing quantity model',()=>{
 const gold=byId.get('gold_bar_1');assert.equal(priceAt(gold,1,1,data.levels),52000);assert.equal(priceAt(gold,5,1,data.levels),260000);
 const one=rankItems(loot,{...state,q:'gold_bar_1',sort:'space'},data.levels)[0],full=rankItems(loot,{...state,q:'gold_bar_1',sort:'space',stackMode:'full'},data.levels)[0];assert.equal(one.metric,26000);assert.equal(full.metric,130000);
 const rounding={...gold,id:'rounding',sellBase:5,stack:3};assert.equal(priceAt(rounding,3,4,data.levels),20);assert.equal(priceAt(rounding,1,4,data.levels)*3,21);
});
test('filter full dataset before pagination, intersect category rarity size stack and favorites',()=>{
 const medical=rankItems(loot,{...state,category:'Medical'},data.levels);assert.equal(medical.length,8);assert.ok(medical.every(i=>i.categoryLabel==='Medical'));
 const selected=rankItems(loot,{...state,rarity:'legendary',stackable:true},data.levels);assert.deepEqual(new Set(selected.map(i=>i.id)),new Set(['gold_bar_1','bush_drugs_3','lab_crystal_3']));
 assert.equal(rankItems(loot,{...state,favorites:true},data.levels,['ring_7'])[0].id,'ring_7');assert.equal(rankItems(loot,{...state,size:'1',q:'wish'},data.levels).length,1);assert.equal(rankItems(loot,{...state,q:'not a real item'},data.levels).length,0);
});
test('stable ties and explicit missing metric rules, never coerce unknown to zero',()=>{
 const sample=[{...loot[0],id:'b',name:'Same',sellBase:0},{...loot[0],id:'a',name:'Same',sellBase:0},{...loot[0],id:'missing',sellBase:null}];
 assert.deepEqual(rankItems(sample,state,data.levels).map(i=>i.id),['a','b']);assert.equal(rankItems(sample,{...state,sort:'name'},data.levels).length,3);
 assert.equal(rankItems([{...loot[0],area:null}],{...state,sort:'space'},data.levels).length,0);assert.equal(rankingPageUrl('space',10),'/rankings/value-per-slot/page/10/');
});
test('selected quantities, occupied cells and tool plans use existing shared contract',()=>{
 let entries=changeRankingSelection([], 'gold_bar_1',4,byId);entries=changeRankingSelection(entries,'ring_7',1,byId);const result=saleEstimate(entries,byId,1,data.levels);assert.equal(result.total,528616);assert.equal(result.cells,3);
 assert.equal(saleEstimate(entries,byId,5,data.levels).total,792924);assert.throws(()=>changeRankingSelection(entries,'ring_7',0,byId));assert.throws(()=>changeRankingSelection(entries,'missing',1,byId));
 for(const kind of ['sale','inventory']){const p=rankingPlan(entries,byId,kind,5);assert.deepEqual(cleanWorkspace(p,kind,byId,s=>s).entries,entries);if(kind==='sale')assert.equal(p.settings.level,5);else assert.equal(p.settings.container,'no-bag');}
});
test('weapon metric ranks use shared model and keep comparisons within two to four',()=>{
 const weapons=buildWeaponCatalog(data.weapons,data.items).map(w=>({...w,categoryLabel:w.classLabel,area:w.width*w.height,favoriteId:w.catalogId,stack:1})),map=new Map(weapons.map(i=>[i.id,i]));
 const rows=rankItems(weapons,{...state,sort:'dps',category:'SMGs',mk:'latest'},data.levels,[],true);assert.equal(rows.length,5);assert.equal(rows[0].dps,233);
 let entries=[];for(const w of weapons.slice(0,4))entries=changeRankingSelection(entries,w.id,1,map,true);assert.throws(()=>changeRankingSelection(entries,weapons[4].id,1,map,true));assert.equal(rankingPlan(entries,map,'weapons').settings.mode,'stats');assert.equal(rankingPlan(entries.slice(0,2),map,'weapons').settings.mode,'combat');assert.throws(()=>rankingPlan(entries.slice(0,1),map,'weapons'));
});
