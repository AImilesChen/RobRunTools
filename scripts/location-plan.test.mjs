import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {locationProfiles} from '../src/lib/location-profiles.mjs';
import {cleanLocationPreparation,cleanLocationPreparations,locationTotals,upsertLocationToolPlan,writeLocationUpdates,LOCATION_PREPARATION_KEY} from '../src/lib/location-plan.mjs';
import {dashboardContext,readDashboard,exportDashboard,parseDashboardBackup,mergeDashboard} from '../src/lib/dashboard-model.mjs';
import {listUrl} from '../src/lib/workspace-state.mjs';
const data=JSON.parse(readFileSync(new URL('../src/data/tool-game-data.json',import.meta.url)));
const byId=new Map(data.items.map(i=>[i.id,i]));
const prepared=()=>({id:'looty-bay-bank',entries:[{id:'gold_bar_1',qty:2},{id:'cash_1',qty:500},{id:'bank_cash_bag',qty:1}],kit:[{id:'drill_1',qty:1,ready:false},{id:'vip_key_5',qty:1,ready:true}],updated:1796140800000});
test('all profile reward, access, refill and step IDs resolve to real tool data',()=>{
 for(const profile of Object.values(locationProfiles))for(const id of [...profile.loot.map(r=>r.id),...profile.kit.map(r=>r.id),...profile.refills.map(r=>r.id),...profile.activity.steps.map(r=>r.item)])assert.ok(byId.has(id),id);
});
test('base loot value excludes tools and separates cargo footprint',()=>{
 const total=locationTotals(cleanLocationPreparation(prepared(),byId),byId,data.levels);
 assert.equal(total.base,164500);assert.equal(total.bonus,0);assert.equal(total.cells,3);
 assert.equal(total.channels.cargo.total,60000);assert.equal(total.channels.cash.total,500);
});
test('reject unrelated IDs, duplicate rewards, fractional counts and invalid ready flags',()=>{
 for(const patch of [
  {entries:[{id:'drill_1',qty:1}]},{entries:[{id:'gold_bar_1',qty:1},{id:'gold_bar_1',qty:1}]},
  {entries:[{id:'gold_bar_1',qty:1.5}]},{entries:[{id:'gold_bar_1',qty:0}]},
  {kit:[{id:'vip_key_4',qty:1,ready:true}]},{kit:[{id:'drill_1',qty:1,ready:'true'}]},
  {updated:Infinity},{id:'__proto__'},
 ])assert.throws(()=>cleanLocationPreparation({...prepared(),...patch},byId));
 assert.throws(()=>cleanLocationPreparations([prepared(),prepared()],byId));
});
test('three keycard purposes remain distinct and source-addressed',()=>{
 assert.ok(locationProfiles['looty-bay-bank'].kit.some(k=>k.id==='vip_key_5'));
 assert.ok(locationProfiles['police-station'].kit.some(k=>k.id==='vip_key_4'));
 assert.ok(locationProfiles['police-station'].kit.some(k=>k.id==='vip_key_2'));
 assert.ok(locationProfiles['art-gallery'].kit.some(k=>k.id==='vip_key_6'));
 assert.ok(locationProfiles['grand-hotel'].kit.some(k=>k.id==='vip_key_1'));
});
test('loot and outbound kit keep separate tool links and named Dashboard plans',()=>{
 const p=prepared(),loot=upsertLocationToolPlan([],p,'loot','Looty Bay Bank'),kit=upsertLocationToolPlan([],p,'inventory','Looty Bay Bank');
 assert.deepEqual(loot[0].plan.entries,p.entries);assert.deepEqual(kit[0].plan.entries,p.kit.map(({id,qty})=>({id,qty})));
 const href=listUrl('/tools/sale-calculator/',p.entries),url=new URL(href,'https://robrun.win');
 assert.deepEqual(JSON.parse(url.searchParams.get('list')),p.entries);
 assert.equal(kit[0].plan.settings.container,'no-bag');
});
test('save updates only this location plan; a full collection is preserved',()=>{
 const other={id:'custom',name:'Looty Bay Bank · loot',updated:1,plan:{version:2,kind:'loot',entries:[],settings:{level:1}}};
 const saved=upsertLocationToolPlan([other],prepared(),'loot','Looty Bay Bank');
 assert.equal(saved[0],other);assert.equal(upsertLocationToolPlan(saved,prepared(),'loot','Looty Bay Bank').length,2);
 const full=Array.from({length:12},(_,i)=>({...other,id:'p'+i}));assert.throws(()=>upsertLocationToolPlan(full,prepared(),'loot','Bank'));assert.equal(full.length,12);
 assert.throws(()=>upsertLocationToolPlan({},prepared(),'loot','Bank'));
});
test('multi-record save rolls back when storage fails midway',()=>{
 const state=new Map([['a','before'],['b','keep']]);let once=true;
 const storage={getItem:k=>state.get(k)??null,setItem:(k,v)=>{if(k==='b'&&once){once=false;throw Error('quota');}state.set(k,v);},removeItem:k=>state.delete(k)};
 assert.throws(()=>writeLocationUpdates(storage,{a:[1],b:[2]}),/Previous records were restored/);
 assert.deepEqual([...state],[['a','before'],['b','keep']]);
});
test('saving a removed kit clears only this location’s old generated kit copy',()=>{
 const p=prepared(),saved=upsertLocationToolPlan([],p,'inventory','Bank');
 const custom={...saved[0],id:'my-kit',name:'My own kit'};
 const result=upsertLocationToolPlan([...saved,custom],{...p,kit:[]},'inventory','Bank');
 assert.deepEqual(result,[custom]);
});
test('Dashboard backup includes preparations and keeps existing matching locations on merge',()=>{
 const ctx=dashboardContext({items:data.items,weapons:data.weapons,favorites:[],maps:[],references:[],containerIds:data.containers.map(c=>c.id),armorIds:data.armor.map(a=>a.id)});
 const saved=new Map([[LOCATION_PREPARATION_KEY,JSON.stringify([prepared()])]]);
 const storage={getItem:k=>saved.get(k)??null};
 const snapshot=readDashboard(storage,ctx);assert.deepEqual(snapshot.errors,{});
 const backup=parseDashboardBackup(exportDashboard(snapshot),ctx);assert.deepEqual(backup.preparations,[prepared()]);
 const incoming={...prepared(),entries:[{id:'cash_1',qty:1}]};
 assert.deepEqual(mergeDashboard(snapshot,{preparations:[incoming]},ctx).data.preparations,[prepared()]);
});
