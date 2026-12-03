import {itemById} from './tool-data';
import {slotsFor, vehicleTotals, vehicleTrunks} from './vehicle-budget.mjs';
import {createShipmentModel, shipmentPlan} from './shipment-model.mjs';
import shipments from '../data/shipments.json';

export const vehicleTypes = {car:'Purchasable cars', rental:'Rental', police:'Police', aircraft:'Helicopter'};
export type VehicleType = keyof typeof vehicleTypes;
export type Metric = 'cells' | 'cargo' | 'price';
export type Vehicle = {
  id:string; name:string; type:VehicleType; art:string; cells:number|null;
  cargo:number|null; price:number|null; record:string|null;
  expandedCells?:number; fullBuildUrl?:string; unlockCost?:number|null;
  patrol?:{seats:number; speed:number};
};

const vehicleArt = (id:string) => `/vehicle-illustrations/${id}.webp`;

const research = createShipmentModel(shipments.nodes);
function freshUnlockCost(id:string) {
  const plan = shipmentPlan({goals:[id], unlocked:[]},research);
  return plan.required.has(id) && !plan.unknownCost ? plan.knownCost : null;
}

// Stock storage and purchase prices for configurable cars are shared with the planner.
const cars = Object.entries(vehicleTrunks).map(([id, trunk]):Vehicle => {
  const item = itemById.get(id)!;
  const fit = Object.fromEntries(slotsFor(id).filter(slot=>slot.family.id==='bag')
    .map(slot=>[slot.key,slot.family.parts.at(-1)]));
  const build = {version:1, car:id, ownCar:false, fit, owned:{}};
  return {id, name:item.name, type:'car', art:vehicleArt(id), cells:trunk.rows*6, cargo:trunk.cargo,
    price:item.buyPrice, record:item.url, unlockCost:freshUnlockCost(id),
    expandedCells:vehicleTotals(build,itemById).rows*6,
    fullBuildUrl:'/tools/vehicle-calculator/?build='+encodeURIComponent(JSON.stringify(build))};
});
const aircraft = itemById.get('romanov_r8')!;
// Build 4055, one entry per base model.
export const vehicles:Vehicle[] = [
  ...cars,
  {id:'fukurou_spark', name:'Fukurou Spark', type:'rental', art:vehicleArt('fukurou_spark'),
    cells:12, cargo:1, price:null, record:null},
  ...([{id:'police_car',name:'Longhorn Guard',seats:4,speed:101},
    {id:'police_longhorn_wild',name:'Longhorn Wild Guard',seats:2,speed:115},
    {id:'police_longhorn_outrider',name:'Longhorn Outrider',seats:4,speed:103}]).map(({id,name,seats,speed}):Vehicle => ({
      id, name, type:'police', art:vehicleArt(id), cells:42, cargo:12, price:null, record:null, patrol:{seats,speed}
    })),
  {id:aircraft.id, name:aircraft.name, type:'aircraft', art:vehicleArt(aircraft.id), cells:null, cargo:null,
    price:aircraft.buyPrice, record:aircraft.url, unlockCost:freshUnlockCost(aircraft.id)}
];
