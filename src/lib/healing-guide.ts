import { itemById } from './tool-data';
import { shipmentTree } from './shipments';
import { shipmentPlan } from './shipment-model.mjs';
import { listUrl } from './workspace-state.mjs';
import places from '../data/map-places.json';
import points from '../data/map-points-published.json';

export const money = (n:number) => '$' + n.toLocaleString('en-US');
function purchase(id:string) {
  const item = itemById.get(id);
  if (!item || item.buyPrice == null) throw new Error('Missing healing guide price for ' + id);
  return item.buyPrice;
}
function research(id:string) {
  const node = shipmentTree.byId.get(id);
  const plan = shipmentPlan({goals:[id], unlocked:[]}, shipmentTree);
  if (!node || node.cost == null || plan.unknownCost) throw new Error('Missing healing research for ' + id);
  return {
    fee:node.cost, total:plan.knownCost, tier:node.tier, years:node.years,
    requires:node.prerequisites.map((parent:string) => shipmentTree.byId.get(parent)!.name).join(', '),
    url:'/research/?unlock=' + id
  };
}

// Build 4055. Full action includes draw and recovery. Injector HP arrives in five pulses.
function medicine(id:string, hp:number, use:number, full:number, cooldown:number, moving:boolean, note:string) {
  const price = purchase(id);
  const item = itemById.get(id)!;
  const rarity = item.rarity.charAt(0).toUpperCase() + item.rarity.slice(1);
  return { id, name:item.name, rarity, hp, price, stack:item.stack, note, research:research(id),
    stats:[
      ['Use', use+' s'], ['Full action', full+' s'], ['Cooldown', cooldown+' s'],
      ['Moving', moving?'Yes':'No'], ['Per cell', item.stack], ['Cost / HP', money(price/hp)], ['Buy', money(price)]
    ]
  };
}
const basic = medicine('painkiller_1',25,1.8,2.65,3,true,'Small top-up');
const epic = medicine('painkiller_2',40,1.8,2.65,3,true,'Larger top-up');
const afak = medicine('afak_1',100,9,10,8,false,'Stand still');
const injector = medicine('injector_1',40,0.9,1.8,4,true,'8 HP × 5 ticks');
const legendary = medicine('injector_2',80,0.9,1.8,4,true,'16 HP × 5 ticks');
export const medicines = [basic,epic,afak,injector,legendary];
export const branches = [afak,epic,injector,legendary];
export const pouch = { price:purchase('belt_1'), ...research('belt_1') };
export const cabinet = { price:purchase('first_aid_cabinet_1'), ...research('first_aid_cabinet_1') };
export const starter = { basic, cost:pouch.price+3*basic.price };
export const cabinetBudget = cabinet.total+cabinet.price;

function kit(title:string, note:string, rows:[typeof basic,number][]) {
  const items = rows.map(([med,qty]) => ({...med, qty}));
  const entries = items.map(({id,qty})=>({id,qty}));
  return {
    title,note,items,
    cells:items.reduce((sum,item)=>sum+Math.ceil(item.qty/item.stack),0),
    cost:items.reduce((sum,item)=>sum+item.price*item.qty,0),
    href:listUrl('/tools/inventory/',entries)+'#tool-workspace'
  };
}
export const kits = [
  kit('First run','Three small heals fit into a single Common pouch slot.',[[basic,3]]),
  kit('Everyday run','Use Painkillers for small gaps. Save the AFAK for a long pause.',[[basic,3],[afak,1]]),
  kit('High-value run','Carry quick recovery and one full heal when your budget allows.',[[epic,2],[injector,2],[afak,1]])
];

const medicinePoints = points.filter(p=>p.mapId==='looty-bay' && p.type==='s-medicine');
export const pointCount = medicinePoints.length;
export const locations = [
  ['pharmacy-sunny','West island'],
  ['pharmacy-downtown','East island'],
  ['loraine-house-se','Lauren Hills']
].map(([id,area])=>{
  const place = places.find(p=>p.id===id);
  const count = medicinePoints.filter(p=>p.placeId===id).length;
  if (!place || !count) throw new Error('Missing medicine location ' + id);
  return {name:place.name, area, count, x:place.u*100, y:place.v*100,
    href:'/map/#place='+id+'&types=s-medicine&view=2d'};
});
if (locations.reduce((sum,p)=>sum+p.count,0)!==pointCount) {
  throw new Error('Medicine search points changed. Review the healing guide map.');
}
