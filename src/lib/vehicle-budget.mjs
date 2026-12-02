// Build 4055: carTrunkDescriptions joins vehicleTrunkInventorySettingsDescriptions.
export const vehicleTrunks = {
  longhorn_van: { rows: 8, bags: 2, cargo: 6, racks: 3 },
  fukurou_tensa: { rows: 2, bags: 1, cargo: 1, racks: 1 },
  longhorn_titan: { rows: 6, bags: 2, cargo: 6, racks: 1 },
  royal_e: { rows: 3, bags: 1, cargo: 2, racks: 1 },
  royal_j: { rows: 6, bags: 3, cargo: 4, racks: 2 },
  longhorn_wild: { rows: 3, bags: 1, cargo: 1, racks: 1 },
  buletti_soltempra: { rows: 2, bags: 1, cargo: 0, racks: 0 }
};

export const families = [
  { id: 'bag', label: 'Trunk bag', group: 'Storage', parts: ['car_inventory_1','car_inventory_2','car_inventory_3'], effects: ['+1 item row','+2 item rows','+3 item rows'] },
  { id: 'rack', label: 'Cargo rack', group: 'Storage', parts: ['car_cargo_1','car_cargo_2'], effects: ['+1 cargo slot','+2 cargo slots'] },
  { id: 'ecu', label: 'ECU', group: 'Performance', parts: ['car_ecu_1','car_ecu_2','car_ecu_3'], effect: 'Top speed' },
  { id: 'turbo', label: 'Turbo kit', group: 'Performance', parts: ['car_turbocharger_1','car_turbocharger_2'], effect: 'Acceleration' },
  { id: 'cooling', label: 'Intercooler', group: 'Performance', parts: ['car_engine_cooling_1','car_engine_cooling_2'], effect: 'Engine performance' },
  { id: 'steering', label: 'Steering rack', group: 'Performance', parts: ['car_steering_rack_1','car_steering_rack_2'], effect: 'Handling' },
  { id: 'rotor', label: 'Rotor', group: 'Performance', parts: ['car_suspension_2'], effect: 'Stability and grip' },
  { id: 'radio', label: 'Police radio', group: 'Utility', parts: ['car_police_radio_1'], effect: 'Patrol information' }
];

export function slotsFor(car) {
  const trunk = vehicleTrunks[car];
  return families.flatMap(family => {
    const count = family.id === 'bag' ? trunk.bags : family.id === 'rack' ? trunk.racks : 1;
    return Array.from({length: count}, (_, i) => ({key: family.id + '-' + (i + 1), family, label: family.label + (count > 1 ? ' slot ' + (i + 1) : '')}));
  });
}

export function exampleVehicle() {
  return {version:1, car:'longhorn_van', ownCar:false, fit:{'bag-1':'car_inventory_1'}, owned:{}};
}

export function vehiclePlan(input) {
  if (!input || input.version !== 1 || !Object.hasOwn(vehicleTrunks,input.car) ||
      typeof input.ownCar !== 'boolean' || !input.fit || typeof input.fit !== 'object' || Array.isArray(input.fit) ||
      !input.owned || typeof input.owned !== 'object' || Array.isArray(input.owned)) throw Error('Unrecognized vehicle build.');
  /** @type {Record<string,string>} */
  const fit = {};
  /** @type {Record<string,number>} */
  const owned = {};
  /** @type {Record<string,number>} */
  const counts = {};
  for (const slot of slotsFor(input.car)) {
    const id = input.fit[slot.key];
    if (!slot.family.parts.includes(id)) continue;
    fit[slot.key] = id;
    counts[id] = (counts[id] || 0) + 1;
  }
  for (const [id,count] of Object.entries(counts)) {
    const n = input.owned[id];
    if (Number.isSafeInteger(n) && n > 0) owned[id] = Math.min(n,count);
  }
  return {version:1,car:input.car,ownCar:input.ownCar,fit,owned};
}

export function trunkId(car, rows) {
  const spec=vehicleTrunks[car];
  const base='car:' + car;
  if(rows===spec.rows) return base;
  if(rows===spec.rows + 3*spec.bags) return base+':max';
  return base+':rows:'+rows;
}

export function intermediateTrunks(containers) {
  return Object.entries(vehicleTrunks).flatMap(([car,spec])=>{
    const base=containers.find(c=>c.id==='car:'+car);
    if(!base) return [];
    return Array.from({length:3*spec.bags-1},(_,i)=>{
      const height=base.height+i+1;
      return {...base,id:trunkId(car,height),height,name:base.name+' · '+height+' rows'};
    });
  });
}

export function vehicleTotals(plan, items) {
  const spec = vehicleTrunks[plan.car];
  let rows = spec.rows, cargo = spec.cargo;
  const counts = new Map();
  for(const slot of slotsFor(plan.car)) {
    const id = plan.fit[slot.key];
    if(!id) continue;
    counts.set(id,(counts.get(id) || 0)+1);
    const gain = slot.family.parts.indexOf(id)+1;
    if(slot.family.id==='bag') rows+=gain;
    if(slot.family.id==='rack') cargo+=gain;
  }
  let partsCost=0, unknown=0;
  const shopping=[...counts].map(([id,count])=>{
    const owned=plan.owned[id] || 0, buy=count-owned, price=items.get(id)?.buyPrice ?? null;
    if(buy && price===null) unknown++;
    else partsCost+=buy*(price ?? 0);
    return {id,count,owned,buy,price};
  });
  const carCost=plan.ownCar?0:items.get(plan.car)?.buyPrice ?? null;
  if(carCost===null) unknown++;
  return {shopping,partsCost,carCost,total:(carCost??0)+partsCost,unknown,rows,cargo,container:trunkId(plan.car,rows)};
}
