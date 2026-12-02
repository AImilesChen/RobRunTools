import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {exampleVehicle, vehiclePlan, vehicleTotals, intermediateTrunks, slotsFor, vehicleTrunks} from '../src/lib/vehicle-budget.mjs';
import {createShipmentModel, shipmentPlan} from '../src/lib/shipment-model.mjs';
const data=JSON.parse(readFileSync(new URL('../src/data/tool-game-data.json',import.meta.url)));
const items=new Map(data.items.map(i=>[i.id,i]));
const research=createShipmentModel(JSON.parse(readFileSync(new URL('../src/data/shipments.json',import.meta.url))).nodes);
test('illustrated van build matches research cost, incremental money and packing capacity',()=>{
  let plan=exampleVehicle();
  let result=vehicleTotals(plan,items);
  assert.deepEqual([result.total,result.rows*6,result.cargo],[181200,54,6]);
  const goals=[plan.car,...Object.values(plan.fit)];
  assert.equal(shipmentPlan({goals,unlocked:[]},research).knownCost,70000);
  assert.equal(shipmentPlan({goals,unlocked:[plan.car]},research).knownCost,20000);
  plan.ownCar=true;
  assert.equal(vehicleTotals(plan,items).total,1200);
  plan.owned={car_inventory_1:1};
  assert.equal(vehicleTotals(plan,items).total,0);
});
test('all allowed grid sizes resolve in the existing inventory planner',()=>{
  const containers=[...data.containers,...intermediateTrunks(data.containers)];
  assert.equal(new Set(containers.map(c=>c.id)).size,containers.length);
  for(const [car,spec] of Object.entries(vehicleTrunks)){
    const plan=vehiclePlan({...exampleVehicle(),car,fit:{}});
    for(let rows=0;rows<=spec.bags*3;rows++){
      let left=rows;
      for(let i=1;i<=spec.bags;i++){
        const gain=Math.min(3,left);left-=gain;
        if(gain)plan.fit['bag-'+i]='car_inventory_'+gain;
      }
      const totals=vehicleTotals(plan,items);
      const container=containers.find(c=>c.id===totals.container);
      assert.equal(container.height,spec.rows+rows);
      assert.equal(container.width,6);
    }
  }
});
test('duplicate bags cost per copy and research once; racks do not add grid cells',()=>{
  const plan=vehiclePlan({...exampleVehicle(),fit:{'bag-1':'car_inventory_1','bag-2':'car_inventory_1','rack-1':'car_cargo_1'},owned:{car_inventory_1:1}});
  const totals=vehicleTotals(plan,items);
  assert.deepEqual([totals.partsCost,totals.rows,totals.cargo],[87700,10,7]);
  assert.equal(shipmentPlan({goals:Object.values(plan.fit),unlocked:[]},research).knownCost,420000);
  const changed=vehiclePlan({...plan,car:'buletti_soltempra'});
  assert.deepEqual(changed.fit,{'bag-1':'car_inventory_1'});
  assert.deepEqual(vehiclePlan(JSON.parse(JSON.stringify(changed))),changed);
});
test('invalid builds, wrong slot families, excess owned quantities and missing prices',()=>{
  assert.throws(()=>vehiclePlan({...exampleVehicle(),car:'constructor'}));
  const plan=vehiclePlan({...exampleVehicle(),fit:{'bag-1':'car_cargo_1','rack-1':'car_cargo_1'},owned:{car_cargo_1:8}});
  assert.deepEqual(plan.fit,{'rack-1':'car_cargo_1'});
  assert.equal(plan.owned.car_cargo_1,1);
  assert.equal(vehicleTotals(exampleVehicle(),new Map()).unknown,2);
  assert.equal(slotsFor('buletti_soltempra').some(s=>s.family.id==='rack'),false);
});
