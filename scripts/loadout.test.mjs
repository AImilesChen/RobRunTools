import test from 'node:test';
import assert from 'node:assert/strict';
import data from '../src/data/tool-game-data.json' with {type:'json'};
import {budget, equipmentGroup, readPlan, starter} from '../src/lib/loadout.ts';

const gear = new Map(data.items.filter(i => i.available && equipmentGroup(i.category))
  .map(i => [i.id, {...i, group:equipmentGroup(i.category)}]));

test('owned armor reduces only the amount left to buy', () => {
  const kit = starter();
  kit.owned.vest1_m1 = 1;
  const {full, owned, remaining} = budget(readPlan(kit, gear), gear);
  assert.deepEqual([full, owned, remaining], [9300, 4000, 5300]);
});
test('the epic bag upgrade adds twelve cells and ten thousand to the budget', () => {
  const kit = starter();
  const cells = id => {const c = data.containers.find(c => c.id === id); return c.width*c.height;};
  assert.equal(cells('backpack_3') - cells(kit.fit.Bag), 12);
  kit.fit.Bag = 'backpack_3';
  assert.equal(budget(kit, gear).full - budget(starter(), gear).full, 10000);
});
test('sharing preserves partial supply ownership and flags unknown purchase prices', () => {
  const kit = starter();
  kit.supplies.pistol_ammo_1 = 10;
  kit.owned.pistol_ammo_1 = 4;
  assert.deepEqual(readPlan(JSON.parse(JSON.stringify(kit)), gear), kit);
  assert.equal(budget(kit, gear).remaining, 9312);
  const unknown = new Map(gear);
  unknown.set('pistol_ammo_1', {...gear.get('pistol_ammo_1'), buyPrice:null});
  assert.equal(budget(kit, unknown).missing, 1);
  assert.equal(budget(kit, unknown).remaining, 9300);
  kit.owned.pistol_ammo_1 = 10;
  assert.equal(budget(kit, unknown).missing, 0);
});
test('invalid share data cannot equip another category or oversubtract owned items', () => {
  const kit = starter();
  assert.throws(() => readPlan({...kit, fit:{Bag:'dp9_m1'}},gear));
  assert.throws(() => readPlan({...kit, owned:{vest1_m1:2}},gear));
  assert.throws(() => readPlan({...kit, supplies:{pistol_ammo_1:-1}},gear));
});
