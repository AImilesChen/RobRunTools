import {baseMoney,projectsById,type BaseProject} from './base-projects';
import {freezerSlots,reactorSeconds} from './production';
import {collections,tiers} from './collections';

export function projectSummary(p:BaseProject) {
 const lead=p.label+' in ROB RUN. ';
 if(p.id==='home_3')return lead+'Compare storage, rack and bench positions with the Small House. The seller and research path are unconfirmed.';
 if(['home_1','wall_1'].includes(p.id))return lead+'Included with your starter plot. See where it fits, what comes with the plot and what to budget for next.';
 if(!p.quantity)return lead+'Check the title and quantity on the district rental sign. Each title costs '+baseMoney(p.price)+' before research and rent.';
 const fee=p.chain.reduce((sum,n)=>sum+(n.cost??0),0);
 const advice=baseChoice(p);
 if(!advice || p.price==null || !p.chain.length || p.chain.some(n=>n.cost==null))return;
 return lead+baseMoney(p.price)+' for one item + '+baseMoney(fee)+' for the full research path. '+advice.question;
}

interface Advice { question:string; answer:string; related:string[] }
const tip=(question:string,answer:string,...related:string[]):Advice=>({question,answer,related});
const decisions:Record<string,Advice>={
 home_1:tip('Do I need to buy my first Trailer?', 'The starter plot includes one. Put your first purchase toward equipment for its single cargo bench position or two storage positions. Move to a Small House if you need both cargo benches at once.', 'cargo_workbench_1','cargo_exchange_workbench_1','home_2'),
 home_2:tip('What do I gain over the Trailer?', 'You gain one cargo bench position, five storage positions, one rack position and one first aid position. Two bench positions let you fit a Cargo Workbench for opening crates and a Contraband Workbench for repacking. Buy those separately.', 'home_1','cargo_workbench_1','cargo_exchange_workbench_1'),
 home_3:tip('Will a Mansion hold more storage furniture?', 'Both the Small House and Mansion have seven storage positions. The Mansion adds three rack positions, one cargo bench position and one first aid position. Its seller and research path are unconfirmed, so the listed item price alone cannot tell you the full cost.', 'home_2','shelving_3'),
 storage_building_1:tip('Should I buy a Warehouse or larger furniture?', 'If you have a spare storage position, one Large Nightstand adds 162 cells. A Warehouse gives you empty positions. Even a single Small Nightstand inside it costs extra, so keep part of your budget for furniture.', 'storage_6','storage_4'),
 workshop_building_1:tip('When do I need a Workshop?', 'A Small House holds two cargo benches. A Workshop holds four in a separate outbuilding, plus four rack positions. Reserve a free plot position and price each bench before committing to the building.', 'home_2','cargo_workbench_1','cargo_exchange_workbench_1'),
 car_garage_1:tip('Is one parking position enough?', 'For one car, this garage offers the same two storage positions as the Large Car Garage. Choose the larger building if you need a second car space or a second rack.', 'car_garage_2'),
 car_garage_2:tip('What changes in the larger garage?', 'You get two parking positions and two racks instead of one of each. Personal storage stays at two positions. If you only want more space for ordinary items, compare storage furniture first.', 'car_garage_1','storage_6'),
 helicopter_garage_1:tip('Which garage should I plan for?', 'Reserve this outbuilding position for helicopter parking. To park one or two cars, budget for the matching car garage instead. Vehicle purchases are separate from the building estimate.', 'car_garage_1','car_garage_2'),
 meth_lab_1:tip('Does the building include the equipment?', 'Budget for the reactor and freezer separately. The first models together add $60,000 in item purchases before research. Compare reactor time and freezer capacity separately when choosing higher tiers.', 'cargo_production_workbench_1','cargo_charge_workbench_lab_freezer_1'),
 narco_farm_1:tip('How much does the first table add?', 'The Grow Room has six table positions. Start with one $40,000 Grow Table, then add another if you can fill more than six planting slots. Six tables cost $240,000 in equipment alone.', 'cargo_charge_workbench_garden_bed'),
 cargo_charge_workbench_garden_bed:tip('How many slots do I need?', 'A single table has six planting slots. Enter the grades you actually use in the grow room planner. When you install a module, time the table before relying on an hourly estimate.', 'narco_farm_1','fan_1','water_pump_2','uv_lamp_3'),
 cargo_workbench_1:tip('Opening a crate or changing its grade?', 'Use this bench for opening compatible cargo. If you want Premium Cargo or Rarity Cargo from a Contraband Cargo crate, reserve the position for the Contraband Workbench. A Trailer has room for just one bench.', 'cargo_exchange_workbench_1','home_1'),
 cargo_exchange_workbench_1:tip('Which crate should I plan for?', 'One Contraband Cargo crate fills one batch. Check the district bonus before counting on Rarity Cargo. With one active position, two consecutive batches take 60 minutes in the planner.', 'cargo_workbench_1','cargo_exchange_workbench_additional_slot_upgrade'),
 collection_table:tip('Which collection should I start with?', 'Check your missing items for a Basic set before buying a table upgrade. Count the sale value of everything you put into the set, then compare it with the packed reward.', 'collection_upgrade_1','collection_upgrade_2','collection_upgrade_3'),
 wall_1:tip('Do I need to budget for a first fence?', 'Your starter plot includes the Farm Fence. Check your plot before adding another fence to your shopping list. The listed price is useful for a separate purchase.', 'wall_2'),
 cargo_charge_workbench_upgrade_evaporator_1:tip('Where does the evaporator fit?', 'Check the upgrade position on your Industrial Freezer. For more freezer slots, compare the freezer tiers directly. The planner uses the freezer model for its capacity calculation.', 'cargo_charge_workbench_lab_freezer_1','cargo_charge_workbench_lab_freezer_2'),
 cargo_exchange_workbench_additional_slot_upgrade:tip('How much time can another position save?', 'If two positions are active, two 30-minute batches can run together. The same two batches take an hour on one position. Check the number of usable positions on your installed bench first.', 'cargo_exchange_workbench_1','cargo_exchange_workbench_additional_double_slot_upgrade'),
 cargo_exchange_workbench_additional_double_slot_upgrade:tip('Do I have enough cargo to use three positions?', 'At three active positions, three crates fit in one 30-minute batch cycle. With two active positions the third crate needs another cycle. For just one crate the extra capacity saves no time.', 'cargo_exchange_workbench_1','cargo_exchange_workbench_additional_slot_upgrade')
};

export function baseChoice(p:BaseProject):Advice|undefined {
 const {id,price}=p;
 if(decisions[id]) return decisions[id];
 const tier=Number(id.slice(-1));
 if (/^(shelving|storage)_[1-6]$/.test(id)){
   const cargo=id.startsWith('shelving');
   const alternative=projectsById.get(id.slice(0,-1)+(tier>3?tier-3:tier+3))!;
   const capacity=parseInt(p.use,10);
   const delta=price!-alternative.price!;
   return tip('Which furniture gives me the same space?',
    p.name+' and '+alternative.name+' each hold '+capacity+(cargo?' cargo slots':' personal inventory cells')+'. The '+p.name+' costs '+baseMoney(Math.abs(delta))+(delta>0?' more':' less')+' before research. '+(cargo?'Choose a cabinet if you need locked cargo storage. Check for a free rack position.':'For cargo, check your rack positions instead. These cells only hold ordinary items.'),alternative.id,cargo?'storage_4':'shelving_1','storage_building_1');
 }
 if(id.startsWith('wall_')){
   const prev=projectsById.get('wall_'+(tier-1))!;
   return tip('How much more should I set aside?', 'The '+p.name+' item costs '+baseMoney(price!-prev.price!)+' more than the '+prev.name+' before research. Check the fence stats at your plot before spending that difference. The price alone cannot establish how long a fence will last.',prev.id);
 }
 if(id.startsWith('plot_sale_')){
   return tip('Which title does my plot need?', 'Read the district title on a vacant plot’s rental sign. Match it to '+p.label+' before researching. '+(tier===1?'One title costs '+baseMoney(price)+' before research. Allow for rent separately.':'Multiply '+baseMoney(price)+' by the quantity shown on the sign. Add each missing research fee once, then allow for rent separately.'),'home_1','wall_1');
 }
 if(id.startsWith('collection_upgrade_')){
   const sets=collections.filter(s=>s.tier===tiers[tier]);
   return tip('Which sets should I check first?', 'The collection calculator lists '+sets.length+' '+tiers[tier]+' sets, including '+sets[0].name+'. Check your missing pieces for this tier before paying for the upgrade. You will also need a Collection Table.', 'collection_table');
 }
 if(/^cargo_production_workbench_[123]$/.test(id)){
   const minutes=Number((reactorSeconds[tier-1]/60).toFixed(1));
   return tip('How long do two loads take?', 'At '+minutes+' minutes per load, allow '+Number((reactorSeconds[tier-1]/30).toFixed(1))+' minutes for two consecutive reactor loads. Freezer capacity is separate. Use your measured yield in the lab planner before estimating income.', 'cargo_production_workbench_'+(tier===3?2:tier+1),'meth_lab_1');
 }
 if(id.startsWith('cargo_charge_workbench_lab_freezer_')){
   const n=freezerSlots[tier-1];
   return tip('Will this freezer fit my batch?', 'This model has '+n+' slots. '+(tier<3?'If you need '+(n+1)+' slots at once, compare the '+freezerSlots[tier]+'-slot model before buying.':'For a six-slot batch, compare the cheaper second model before paying for two extra slots.')+' Reactor time is a separate step.', 'cargo_charge_workbench_lab_freezer_'+(tier===3?2:tier+1),'meth_lab_1');
 }
 if(id.startsWith('defense_module_')){
   return tip('Can I trade for this fuse?', tier===1?'The listed fuse trade requires an Epic fuse. Keep this one for a matching panel or check the Epic model before visiting the trader.':tier===2?'This Epic fuse plus $250,000 can be traded for a Legendary Electronic Fuse. If you need the Epic one for your own panel, reserve it before planning the trade.':'The trade costs one Epic fuse plus $250,000. Compare that with the item purchase and any remaining research fees. Count the fuse you give up when comparing costs.', 'defense_module_'+(tier===2?3:2));
 }
 if(id.includes('_alarm_')){
   const peers=['personal_alarm_1','location_alarm_1','clan_alarm_1'].filter(v=>v!==id);
   return tip('Which alarm matches my panel?', 'Check that the panel asks for '+p.label+' before buying. The three alarm records have distinct research paths. Compare the item prices below only after confirming the scope you need.', ...peers);
 }
 if(['fan_1','water_pump_2','uv_lamp_3'].includes(id)){
   return tip('How do I measure the benefit?', 'On the same Grow Table, time a cycle before and after fitting the '+p.name+'. Keep the planting mix fixed. Select the matching module in the planner and enter the new cycle in minutes to compare harvest intervals.', 'cargo_charge_workbench_garden_bed','narco_farm_1');
 }
 if(id.startsWith('cargo_production_workbench_upgrade_')){
   return tip('Should I buy the reactor first?', 'The '+p.name+' fits a Chemical Reactor. If you still need the first reactor, budget '+baseMoney(price!+projectsById.get('cargo_production_workbench_1')!.price!)+' for the two items before research. The planner times the base reactor tier and does not assume a speed bonus from this part.', 'cargo_production_workbench_1','meth_lab_1');
 }
 if(id.startsWith('money_workbench_speedup_') || id.startsWith('cargo_exchange_workbench_speedup_upgrade_')){
   const cash=id.startsWith('money');
   const other=projectsById.get(id.slice(0,-1)+(tier===1?2:tier-1))!;
   return tip('Is the next purchase worth it?', 'Compare '+p.label+' with '+other.label+'. The item price difference is '+baseMoney(Math.abs(price!-other.price!))+' before research. '+(cash?'Check the Laundering Desk’s processing time with the same amount of cash before comparing runs.':'A Label Printer fits the Contraband Workbench. If the queue is full, compare the Tool Box options for additional positions.'),other.id,...(cash?[]:['cargo_exchange_workbench_1','cargo_exchange_workbench_additional_slot_upgrade']));
 }
}
