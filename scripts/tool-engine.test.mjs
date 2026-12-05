import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';
import {saleEstimate,normalizeEntries,damageAt,combatEstimate,packInventory,canPlace,arrangedInventory} from '../src/lib/tool-engine.mjs';
const data=JSON.parse(await readFile(new URL('../src/data/tool-game-data.json',import.meta.url))),byId=new Map(data.items.map(i=>[i.id,i]));
test('imported variants have unique identities, with different full and unfilled sale bases',()=>{assert.equal(byId.size,data.items.length);assert.equal(new Set(data.weapons.map(w=>w.id)).size,46);assert.equal(data.items.find(i=>i.sourceId==='action_camera_1_cumulative').sellBase,1500);assert.equal(data.items.find(i=>i.sourceId==='action_camera_1_full').sellBase,50000);assert.notEqual(data.items.find(i=>i.sourceId==='injector_1').id,data.items.find(i=>i.sourceId==='injector_2').id);});
test('sale uses a single base, separate goods/cargo rates, and face value cash',()=>{
 const cash=data.items.find(i=>i.channel==='cash'),cargo=data.items.find(i=>i.sourceId==='bank_cash_bag');
 const rows=[{id:'gold_bar_1',qty:1},{id:cargo.id,qty:1},{id:cash.id,qty:1000}];
 assert.equal(saleEstimate(rows,byId,1,data.levels).total,113000);
 const sale=saleEstimate(rows,byId,5,data.levels);assert.equal(sale.channels.goods.total,78000);assert.equal(sale.channels.cargo.total,75000);assert.equal(sale.channels.cash.total,1000);assert.equal(sale.total,154000);
});
test('invalid, overflowing and unknown quantities are rejected; duplicates merge',()=>{
 for(const qty of [0,-1,1.5,NaN,1000001])assert.throws(()=>normalizeEntries([{id:'gold_bar_1',qty}],byId));
 assert.throws(()=>normalizeEntries([{id:'missing',qty:1}],byId));assert.deepEqual(normalizeEntries([{id:'gold_bar_1',qty:2},{id:'gold_bar_1',qty:3}],byId),[{id:'gold_bar_1',qty:5}]);
});
test('weapon timing uses intervals between shots, falloff and reload boundaries',()=>{
 const a=data.weapons.find(w=>w.name==='CB45 Mk1'),b=data.weapons.find(w=>w.name==='RC 5.56 Mk1'),none=data.armor[0];
 assert.equal(combatEstimate(a,30,'body',none).seconds,.77);assert.equal(combatEstimate(b,30,'body',none).seconds,.54);
 assert.ok(damageAt(a,100)<damageAt(a,30));assert.equal(combatEstimate({...a,magazine:7},30,'body',none).reloads,1);assert.equal(combatEstimate({...a,magazine:8},30,'body',none).reloads,0);
 assert.equal(combatEstimate({...a,magazine:7,reloadLowerBound:true},30,'body',none).lowerBound,true);
});
test('headshots and armour affect each pellet and do not create negative armour',()=>{
 const w=data.weapons.find(w=>w.name==='CB45 Mk1');assert.ok(combatEstimate(w,30,'head',data.armor[0]).shots<combatEstimate(w,30,'body',data.armor[0]).shots);
 assert.ok(combatEstimate(w,30,'body',data.armor.at(-1)).shots>combatEstimate(w,30,'body',data.armor[0]).shots);
});
test('packing respects shape, bounds, stacking and cargo separation with huge quantities',()=>{
 const cash=data.items.find(i=>i.channel==='cash'),cargo=data.items.find(i=>i.channel==='cargo');const box={width:6,height:3};
 const result=packInventory([{id:cash.id,qty:1000000},{id:cargo.id,qty:1}],byId,box);assert.equal(result.placements.length,18);assert.equal(result.used,18);assert.equal(result.left.find(x=>x.id===cash.id).qty,550000);assert.ok(result.left.find(x=>x.id===cargo.id));
 assert.equal(canPlace(cash,6,0,box,[],byId),false);assert.equal(canPlace(cash,0,0,box,result.placements,byId),false);
});
test('manual positions survive compatible additions; smaller containers preserve overflow',()=>{
 const cash=data.items.find(i=>i.channel==='cash'),rows=[{id:cash.id,qty:25000}],box={width:6,height:3};
 const placed=packInventory(rows,byId,box,[{uid:'x',id:cash.id,qty:25000,x:5,y:2}]);assert.equal(placed.placements[0].x,5);
 const small=packInventory(rows,byId,{width:1,height:1},placed.placements);assert.equal(small.placements[0].x,0);assert.equal(small.left.length,0);
 const arranged=arrangedInventory(rows,byId,box);assert.equal(arranged.used,1);
});
test('checked lottery tickets retain their face values at every Notoriety level',()=>{
 const tickets=[['low',1],['medium',10000],['high',250000],['jackpot',1000000]];
 for(const [tier,amount] of tickets){
  const entries=[{id:'lottery_ticket_'+tier+'_1',qty:1}];
  for(const {level} of data.levels)assert.equal(saleEstimate(entries,byId,level,data.levels).total,amount);
 }
});
test('unknown prices are excluded and counted rather than appearing as zero-priced loot',()=>{const local=new Map(byId);local.set('unknown',{...data.items[0],id:'unknown',sellBase:null});const result=saleEstimate([{id:'unknown',qty:3},{id:'gold_bar_1',qty:1}],local,5,data.levels);assert.equal(result.unknown,3);assert.equal(result.total,78000);assert.equal(result.lines[0].total,null);});
test('packing conserves every quantity across several shapes and container sizes',()=>{const records=data.items.filter(i=>i.channel!=='cargo').slice(0,30),rows=records.map((r,i)=>({id:r.id,qty:1+i%9}));for(const container of [{width:6,height:3},{width:6,height:9}]){const result=packInventory(rows,byId,container);for(const row of rows){const placed=result.placements.filter(p=>p.id===row.id).reduce((s,p)=>s+p.qty,0),left=result.left.find(x=>x.id===row.id)?.qty||0;assert.equal(placed+left,row.qty);}for(const p of result.placements)assert.ok(canPlace(byId.get(p.id),p.x,p.y,container,result.placements,byId,p.uid));}});
