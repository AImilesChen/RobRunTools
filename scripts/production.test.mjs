import test from 'node:test';
import assert from 'node:assert/strict';
import pricesSnapshot from '../src/data/tool-game-data.json' with {type:'json'};
import {shoppingList,packingRecipes,packingTable} from '../src/lib/production.ts';
const prices=Object.fromEntries(pricesSnapshot.items.map(i=>[i.id,{name:i.name,buy:i.buyPrice}]));
test('each packing recipe expands every ingredient and adds one reusable table',()=>{
  assert.equal(packingRecipes.length,34);
  for(const recipe of packingRecipes){
    const plan={...examplePlan(),selected:recipe.id,targets:[{id:recipe.id,qty:3}]};
    const rows=shoppingList(readPlan(JSON.stringify(plan)),prices);
    for(const [id,n] of recipe.parts)assert.equal(rows.find(row=>row.id===id).need,n*3);
    assert.equal(rows.find(r=>r.id===packingTable).need,1);
  }
});
test('shared packing materials use inventory once and facility goals use the building item price',()=>{
  const targets=['collection_reward_cargo_0','collection_reward_cargo_7',packingTable,'workshop_building_1','storage_building_1','car_garage_1'].map(id=>({id,qty:1}));
  const plan={...examplePlan(),targets,inventory:{alcohol_box_1:15},ownedFacilities:['storage_building_1']};
  const rows=shoppingList(plan,prices);
  assert.equal(rows.find(r=>r.id==='alcohol_box_1').missing,5);
  assert.deepEqual(rows.filter(r=>r.facility).map(r=>[r.id,r.need,r.cost]).sort(),[[packingTable,1,15000],['workshop_building_1',1,75000],['storage_building_1',1,0],['car_garage_1',1,25000]].sort());
});
import { craftTotals, examplePlan, labTotals, materialTotals, newTable, productionLink, readPlan, setTarget, tableTotals } from '../src/lib/production.ts';

test('shared stock applies once and updates replace an existing target', () => {
  const p = examplePlan();
  const result = materialTotals(p);
  assert.deepEqual([result.required, result.missing, result.budget], [8, 6, 60000]);
  const targets = setTarget(p.targets, 'premium', 7);
  assert.equal(targets.length, 2);
  assert.equal(materialTotals({...p, targets, price:null}).budget, null);
  assert.equal(materialTotals({...p, targets, owned:9, price:null}).budget, 0);
});

test('old single-recipe saves preserve their target, inventory and farm configuration', () => {
  const p = {...examplePlan(), version:1, recipe:'rarity',target:4,owned:3};
  for(const key of ['targets','selected','researched','ownedFacilities']) delete p[key];
  const migrated = readPlan(JSON.stringify(p));
  assert.deepEqual(migrated.targets,[{id:'rarity',qty:4}]);
  assert.equal(materialTotals(migrated).missing,1);
  assert.deepEqual(migrated.tables,p.tables);
  assert.deepEqual(readPlan(JSON.stringify(migrated)), migrated);
});

test('facility handoff carries the stable node ID and distinct research state', () => {
  const url = new URL(productionLink('workshop_building_1',true,true),'https://robrun.win');
  assert.equal(url.searchParams.get('target'),'workshop_building_1');
  assert.equal(url.searchParams.get('unlocked'),'1');
  assert.equal(productionLink('unmapped-target'),undefined);
  assert.throws(()=>readPlan(JSON.stringify({...examplePlan(),targets:[{id:'workshop_building_1',qty:2}]})));
});

test('six crates require four purchases, six batches and three station hours', () => {
  const { missing, budget, batches, minutes } = craftTotals(examplePlan());
  assert.deepEqual({ missing, budget, batches, minutes }, { missing: 4, budget: 40000, batches: 6, minutes: 180 });
});

test('unknown prices apply only to shortages, and stocked inputs still take time to process', () => {
  const p = { ...examplePlan(), price: null };
  assert.equal(craftTotals(p).budget, null);
  for (const owned of [6, 8]) {
    const result = craftTotals({ ...p, owned });
    assert.equal(result.budget, 0);
    assert.equal(result.missing, 0);
    assert.equal(result.minutes, 180);
  }
});

test('parallel batches round up and the selected recipe determines the output', () => {
  for (const [lanes, minutes] of [[2, 90], [3, 60]]) {
    const result = craftTotals({ ...examplePlan(), target: 5, recipe: 'rarity', lanes });
    assert.equal(result.minutes, minutes);
    assert.equal(result.output, 5);
    assert.equal(result.recipe.output, 'cargo_alcohol_grade_3');
  }
});

test('grow tables retain separate slots and use observed cycles for upgraded tables', () => {
  const first = newTable(true);
  const second = newTable();
  second.slots[1] = 3;
  second.upgrades[0] = true;
  assert.deepEqual(tableTotals(first, 1), { count: 6, low: 12, high: 24, lowValue: 48000, highValue: 96000, cycle: 60, interval: 60 });
  assert.equal(tableTotals(second, 10).interval, null);
  second.measured = 48;
  assert.equal(tableTotals(second, 10).interval, 50);
  assert.deepEqual(readPlan(JSON.stringify({ ...examplePlan(), tables: [first, second] })).tables, [first, second]);
});

test('lab tiers and observed zero yields retain their meanings', () => {
  for (const [tier, minutes, capacity] of [[1, 60, 4], [2, 53, 6], [3, 8 * 337 / 60, 8]]) {
    const result = labTotals({ ...examplePlan(), reactor: tier, freezer: tier });
    assert.deepEqual(result, { minutes, capacity, units: null, gross: null });
  }
  assert.equal(labTotals({ ...examplePlan(), yield: 0 }).gross, 0);
  assert.deepEqual(labTotals({ ...examplePlan(), yield: 3, unitPrice: 100, loads: 2 }), { minutes: 120, capacity: 4, units: 6, gross: 600 });
});

test('invalid stored data cannot drive the calculators', () => {
  for (const change of [{ version: 0 }, { mode: 'other' }, { loads: 1.5 }, { lanes: 0 }, { tables: [] }, { recipe: 'unknown' }]) {
    assert.throws(() => readPlan(JSON.stringify({ ...examplePlan(), ...change })));
  }
});
