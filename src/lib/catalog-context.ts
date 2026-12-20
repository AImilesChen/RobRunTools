import {projectsById,baseMoney} from './base-projects';
import {catalogItems, type CatalogItem} from './catalog-items';
import {itemById,toolData} from './tool-data';
import {archive} from './verified-history';
import {displayDate,money} from './item-history.mjs';
import {weaponCatalog,weaponByCatalogId} from './weapon-catalog';
import {mapPoints} from './map-data';
import {cargoLinks} from './catalog-cargo';

type Step = [string,string];
type Note = {kind:string; text:string; step:Step; group?:string};
export const notes = new Map<string,Note>();
function add(id:string,kind:string,text:string,step:Step,group?:string){
  if(notes.has(id)) throw Error('Duplicate item note '+id);
  notes.set(id,{kind,text,step,group});
}
const item=(id:string):Step=>{
  const record=catalogItems.find(x=>x.id===id);
  if(!record) throw Error('Missing related item '+id);
  return [record.name,'/items/'+record.slug+'/'];
};
const location=(name:string,slug:string):Step=>[name,'/locations/'+slug+'/'];
const bank=location('Looty Bay Bank','looty-bay-bank'),hotel=location('Grand Hotel','grand-hotel');
const police=location('Police Station','police-station'),gallery=location('Art Gallery','art-gallery');
const cash:Step=['Cash and banking','/guides/cash-and-banking/'], trade:Step=['Check the exchange list','/barter/'];
const motel:Step=['Explore the motel','/map/motel/'], prison:Step=['Prison map','/map/prison/'];
const production:Step=['Plan a batch','/production/'],vehicles:Step=['Compare vehicles','/rankings/vehicles/'];
const base:Step=['Plan a base','/base-building/'], cargo:Step=['Browse cargo','/items/category/cargo/'];
const map=(name:string,type:string):Step=>{
  const count=mapPoints.filter(p=>p.mapId==='looty-bay'&&p.type===type).length;
  if(!count)throw Error('Missing map type '+type);
  return ['Map · '+count+' '+name,'/map/#types='+type+'&tab=points'];
};
const doors=map('door markers','s-door'), safes=map('safe markers','s-safe'), parking=map('parking points','s-parking');
const containers=map('container markers','s-container');
const list=(group:string,rows:Record<string,[string,string,Step]>)=>{
  for(const [id,[kind,text,link]] of Object.entries(rows))add(id,kind,text,link,group);
};

// These are navigation targets. Only confirmed exchanges are labelled as trades.
list('npc',{
  banker_npc:['Banking','Check which balance you want to change before visiting the bank. The banking guide separates cash in your bag, account funds and laundering.',cash],
  barter_trader:['Motel trade','At Lenny’s Motel, go past the bar to the Goods for Goods door. Check the required rarity and full state of each item before you confirm.',trade],
  city_barter_trader:['Trade landmark','Looking for Goods for Goods? Use the door inside Lenny’s Motel. A similar door in the city does not confirm that the same offers are available.',motel],
  laptop:['Black Market','Look up the purchase cost and research requirements before buying equipment. Use the project budget for a workstation and its upgrades.',base],
  city_npc_grand_hotel:['Hotel contact','Use the Grand Hotel plan to find the building and check access requirements. The locked room needs a Grand Hotel keycard. A visit to Jeenx does not establish room access.',hotel],
  city_npc_bank:['Bank contact','Zeepeye is filed with the bank. For a vault run, check the drill and ID card requirements before leaving. For deposits, follow the banking guide instead.',bank],
  city_npc_museum:['Gallery contact','Use the gallery floor guide to plan a visit around the art exhibits. Check the tool list for your chosen targets before travelling to the building.',gallery],
  city_npc_sheriff:['Police contact','For a police station visit, check which area you need. The armory has its own ID card. Check your access before bringing a full loadout.',police],
  settlement_npc_crime:['Settlement contact','Check the district and the rental sign at the plot before choosing a land title. Use the settlement layout to find candidate plots.', ['Settlement map','/map/settlements/']],
  strip_dancer_target:['Entertainment','For a club visit, search the city map for Strip Club in Sunny Beach. Check the building markers separately from the character interaction.', ['Search Looty Bay','/map/']],
});
list('furniture',{
  bedside_cabinet:['Storage','Search the bedside table separately from the wardrobe in the same room. If space is tight, compare small finds by value per cell.', ['Value per cell','/rankings/value-per-slot/']],
  window_blinds_target:['Window covering','Look for the interaction prompt on the blinds, then check the window separately before planning an exit.',item('door_window_target')],
  cupboard:['Room storage','Check the cabinet in the room you are searching. The kitchen cabinet has its own entry. A cabinet search can yield different items on different runs.',item('cupboard_kitchen')],
  cupboard_kitchen:['Kitchen storage','Check the kitchen units separately from freestanding cupboards. For lottery tickets, cabinet searches are a reported lead, with no guaranteed drop.',item('lottery_ticket')],
  cop_salary_box:['Police storage','Use the police station guide to check the restricted areas. Treat confiscated goods as a search target until you can identify what you took.',police],
  safe_close_panel_target:['Vault controls','Identify the vault panel before spending a tool on a nearby door. Check the bank route for the order of the vault and inner access steps.',bank],
  safe_bank_deposit_box:['Bank storage','Check the individual deposit boxes and keep their keys separate from the Bank Gold Vault ID Card. Use the map to find deposit box markers.',map('deposit boxes','s-deposit_box')],
  door:['Access','Check the prompt for the exact lock or card before choosing your tools. The map marks doors, but it cannot tell whether another player opened one.',doors],
  cupboard_ambry:['Room storage','Search the dresser and check the revealed item names before filling your bag. The inventory planner can test whether the shapes fit together.', ['Plan bag space','/tools/inventory/']],
  prison_escape_point:['Prison exit','Use the prison layout when looking for this exit. The route for leaving Looty Bay during a regular run is a separate trip.',prison],
  rack_lever:['Mechanism','Look for a prompt on the lever and check which nearby object responds. Keep the vault control panel separate when planning bank access.',item('safe_close_panel_target')],
  office_cabinet:['Office storage','Check the cabinet and the computer as separate targets. If you plan to use a secured computer, verify the USB variant before the run.',item('cumulative_charger_usb_rubber_ducky')],
  planning_board:['Planning','Check the board for your current objective. For a run with friends, confirm the same State and party before travelling together.', ['Join friends','/guides/how-to-play-with-friends/']],
  vehicle_loot:['Vehicle storage','Check the roof box prompt for access. For your own vehicle, compare the bag grid with cargo slots before adding a rack.', ['Plan trunk space','/tools/trunk/']],
  roulette:['Motel activity','Look for the roulette area at Lenny’s Motel. Check the stake in the game before playing and keep travel cash separate.',motel],
  safe:['Fixed safe','Check whether the safe stays in the building or appears as cargo. A fixed safe is a search target. Only quote a Portable or Expensive Safe after identifying the cargo.',safes],
  cupboard_tool:['Tool storage','Check the tool cabinet for the item you need. For an exchange, compare its rarity and condition to the trader’s requirement before leaving.',trade],
  safe_door_target:['Bank vault','Bring the drill for the bank vault and check the inner door’s card requirement separately. A Safe Key has a different role.',bank],
  door_window_target:['Window','Check the window itself after locating the blinds. If the opening cannot be used, locate a door before committing to the route.',doors],
  undercarriage:['Vehicle inspection','Check the underside of the vehicle separately from the roof box and trunk. Use nearby parking markers to plan your return route.',parking],
});


const projects:Record<string,[string,string]> = {
  builder_cargo_charge_workbench_evaporator_slot:['cargo_charge_workbench_upgrade_evaporator_1','Check the freezer before buying an evaporator. Start with one upgrade and include its research cost.'],
  builder_cargo_charge_workbench_fan_slot:['fan_1','Check the fan position on the grow table. Compare it alongside the pump and UV lamp before selecting a growing setup.'],
  builder_cargo_charge_workbench_glow_lamp_slot:['uv_lamp_3','Match the lamp position with the UV Lamp in the project list. Check the tier before using its cost.'],
  builder_cargo_charge_workbench_lab_freezer_slot:['cargo_charge_workbench_lab_freezer_1','Compare freezer capacity with your reactor output. Start with the first freezer tier to check fit and cost.'],
  builder_cargo_charge_workbench_refrigerant_slot:['lab_speed_2','Check which refrigerant your freezer accepts before budgeting the upgrade.'],
  builder_cargo_charge_workbench_slot:['cargo_charge_workbench_garden_bed','Start with a Grow Room. Check the garden bed before budgeting the individual growing modules.'],
  builder_cargo_charge_workbench_water_pump_slot:['water_pump_2','Check the water pump position and match its tier. The pump is budgeted separately from the fan.'],
  builder_cargo_exchange_workbench_additional_slot:['cargo_exchange_workbench_additional_slot_upgrade','For more parallel jobs, compare the single and double slot Tool Boxes before buying.'],
  builder_cargo_exchange_workbench_speedup:['cargo_exchange_workbench_speedup_upgrade_1','Review the Label Printer for processing speed. For more simultaneous jobs, look at the Tool Box instead.'],
  builder_cargo_production_workbench_converter_slot:['cargo_production_workbench_upgrade_converter_1','Confirm the reactor is installed before budgeting the converter. Check the upgrade separately from the reactor price.'],
  builder_cargo_production_workbench_engine_slot:['cargo_production_workbench_upgrade_engine_1','Use the engine position on the reactor. Check the Industrial Engine project before spending on vehicle parts.'],
  builder_cargo_production_workbench_thermometer_slot:['cargo_production_workbench_upgrade_thermometer_1','Look for the Industrial Thermometer when fitting a reactor. The regular Thermometer appears under a different record.'],
  builder_defense_panel:['defense_module_1','Check the matching security panel before buying an Electronic Fuse. Compare the defense module with your existing protection.'],
  builder_first_aid_cabinet:['first_aid_cabinet_1','Look for the first-aid cabinet position on the structure plan. Budget the cabinet separately, then follow the installation guide.'],
  skill_cargo_exchange_workbench_0:['cargo_exchange_workbench_1','Research the bench, buy the unit and place it before bringing Contraband Cargo for repacking.'],
  skill_cargo_open_workbench_0:['cargo_workbench_1','Check the workbench for opening cargo. For repacking Contraband Cargo, use the Contraband Workbench.'],
};
for(const [id,[key,text]] of Object.entries(projects)){
  const project=projectsById.get(key)!;
  add(id,id.startsWith('skill_')?'Workbench access':'Equipment slot',text,[project.label+' · '+baseMoney(project.price)+' project item',project.path],'workbenches');
}
add('builder_special_module_slot','Module slot','Check the host building and the module named on its plan. Match both before buying an upgrade. A slot alone does not identify a compatible module.',base,'workbenches');

const lab:Step=['Plan laboratory output','/production/?mode=lab'];
const farm:Step=['Plan a growing cycle','/production/?mode=farm'];
const exchange=map('cargo exchanges','s-cargo-exchange');
list('production',{
  lab_quality_1:['Reactor module','Identify the engine position on your Chemical Reactor before shopping for a matching upgrade.',item('builder_cargo_production_workbench_engine_slot')],
  lab_quality_2:['Reactor module','Match the thermometer position on the reactor with the industrial upgrade before planning a batch.',item('builder_cargo_production_workbench_thermometer_slot')],
  lab_quality_3:['Reactor module','Check the Chemical Reactor’s converter position. Review the project requirements separately from the recipe.',item('builder_cargo_production_workbench_converter_slot')],
  lab_flask_1_cumulative:['Lab supplies','Check the remaining uses on the flask set before choosing a batch size. The number of sets in your bag alone cannot establish the available uses.',lab],
  cargo_exchange_workbench_additional_slot:['Repacking capacity','Compare the single and double Tool Box before choosing how many repacking slots to add.',item('builder_cargo_exchange_workbench_additional_slot')],
  cargo_exchange_workbench_upgrade_additional:['Repacking capacity','This slot belongs to the repacking bench. Use the Tool Box project to budget extra slots for Contraband Cargo.',item('builder_cargo_exchange_workbench_additional_slot')],
  cargo_exchange_workbench_upgrade_speedup:['Repacking time','Check the Label Printer on the Contraband Workbench when planning faster repacking.',item('builder_cargo_exchange_workbench_speedup')],
  cargo_open_workbench_upgrade_additional_slot_stat:['Opening capacity','Check the Bench Vise when planning extra capacity for opening cargo. The repacking bench has separate upgrades.',item('cargo_open_workbench_slot_1')],
  cargo_open_workbench_upgrade_speed_up_stat:['Opening time','Check which tools your Cargo Workbench accepts for the crate you want to open. Repacking times belong to another bench.',item('cargo_open_workbench_1')],
  cargo_contraband_bag_1:['Illegal electronics','Read the cargo label before planning a batch. Only choose the Contraband Cargo recipe if the bench accepts this load.',production],
  cargo_contraband_bag_2:['Illegal alcohol','Check whether the repacking bench accepts this cargo before booking a slot. The cargo name alone does not establish its output.',production],
  cargo_box:['Sealed cargo','Check the opening requirements on the crate before choosing between your Cargo Workbench and a cargo exchange.',item('cargo_open_workbench_1')],
  cargo_weapon_box_1:['Weapon cargo','Check whether the label reads Weapon Box or Weapon Parts Box. Parts boxes have multiple rarities and different payouts.',exchange],
  cargo_sell:['Cargo exchange','Reserve cargo space in the vehicle. Take cargo to the Smuggler and check the offer using the cargo bonus for your Notoriety level.',exchange],
  collection_reward_cargo:['Collection reward','Identify the set you packed first. Match its reward tier in the Collection Calculator before quoting the crate.', ['Compare collection sets','/tools/collection-calculator/']],
  money_workbench:['Cash processing','Check the amount you can process at the Laundering Desk before planning a deposit. The Banknote Counter is a separate upgrade.',item('money_workbench_speedup_1')],
});
for(const [prefix,slot] of [['uv_lamp','glow_lamp'],['water_pump','water_pump'],['fan','fan']]){
  for(const n of [1,2,3]){
    const id=prefix+'_'+n;
    if(!projectsById.has(id))add(id,'Growing module · '+n,'Match the module grade to the one shown in the Grow Room. Check all three positions in the production planner before estimating the output. A price from a different grade would change the budget.',item('builder_cargo_charge_workbench_'+slot+'_slot'),'growing');
  }
}
list('field',{
  defense_block:['Base access','Identify which structure you are securing, then check the panel and its compatible defense module.',item('builder_defense_panel')],
  defense_block_decoder_offense_stat:['Breaching stat','Check the Decoder grade requested by the interaction before assigning one to a trade. The Epic Decoder has two exchange routes.',trade],
  defense_block_module_defense_stat:['Defense stat','Review the fuse fitted to the security panel before comparing higher grades. Count the installed unit separately from spares.',item('defense_module_1')],
  battle_pass_random_safe_key:['Reward key','Read the name of the key you receive before choosing a destination. A random reward entry cannot identify a particular safe.',item('safe_key_1')],
  idcard_key_1:['Access card','Read the full card label. A Police Armory ID Card and a Bank Gold Vault ID Card lead to different targets. Check the requested trade for that exact card.',trade],
  cumulative_charger_usb_rubber_ducky:['Computer interaction','Check the USB state and the points required at the computer. Keep a full tool separate if you need it for a trade.', ['Compare USB tools','/guides/usb-hacking-tool/']],
  bolt_cutter_1:['Cutting tool','Match the rarity before buying. The Uncommon and Legendary cutters have separate costs. Compare the two references below.', ['Compare tools','/items/category/breaking-tools/']],
  drill_target:['Drill interaction','For a bank run, take the physical Drill to the vault. The trade for a Drill requires specific full tools. Check the equipment record before packing.',item('drill_1')],
  vehicle_lockpick_1:['Trunk access','Read the vehicle prompt before spending a lockpick. A trunk lock and a building door can request different tools.',parking],
  atm:['Banking location','Locate a nearby ATM first. Check the balance and the transaction amount in game before leaving the machine.',map('ATMs','s-atm')],
  cash_loot:['Cash pickup','Check how much cash was added after pickup. Use the amount in your inventory to plan bag space and a bank visit.',item('cash_1')],
  default_helicopter:['Aircraft','Compare the named Romanov R8 with the vehicle list. Check the actual aircraft before assuming it supports car upgrades.',item('romanov_r8')],
  default_car:['Road vehicle','Find the model on your vehicle before budgeting trunk upgrades. Start with the first vehicle guide if you are still comparing rentals and purchases.', ['Choose a first vehicle','/guides/first-vehicle/']],
  police_car:['Police vehicle','Look for Longhorn Guard in the vehicle ranking. Check access type and cargo slots before comparing it with a car you can buy.',vehicles],
  nitro_car_upgrade:['Vehicle upgrade','Choose the vehicle in the planner first. Only include a performance part if it appears in a compatible slot for that model.', ['Check vehicle upgrades','/tools/vehicle-calculator/']],
  revive_item:['Recovery item','Check the recovery prompt before relying on a Lucky Coupon. For a run with low health, compare usable healing items and the First Aid Cabinet.', ['Healing guide','/guides/how-to-heal/']],
  poker_chips_1:['Casino chips','Check the amount shown at the table before placing a stake. Keep poker chips separate from the cash balance in your sale estimate.',item('roulette')],
  weapon_trinket_8:['Weapon accessory','Check the Chronograph in the weapon customization screen. Compare base weapon stats separately before assuming a damage or fire-rate bonus.', ['Compare weapons','/tools/weapon-compare/']],
  skin_center_sample_offer:['Vehicle bundle','Check the contents of the Thunder X offer before buying. Use the exact vehicle model for carrying capacity and purchase costs.',vehicles],
  vendor_card:['Black Market contact','For a delivery, identify the actual product first. Check the research path in Shipments and budget the purchase separately.', ['Explore Shipments','/research/']],
  vendor_tree_unknown_item:['Unidentified unlock','Find the surrounding unlocks in Shipments and check their position in the tree. If the name is still missing, send the tier, adjacent unlock and game build through Feedback.', ['Find a research node','/research/']],
  tattoo_unlock:['Tattoo access','Find the design in the tattoo list first. Check the unlock requirement shown in game before committing to it.',item('tattoo_set_0')],
  tattoo_unlock_point:['Tattoo interaction','Use the interaction prompt to see available designs. Check the preview before choosing between identically named designs.',item('tattoo_set_0')],
});
export const designs=catalogItems.filter(i=>i.id.startsWith('tattoo_set_0_grade_')).sort((a,b)=>a.name.localeCompare(b.name));
add('tattoo_set_0','Tattoo collection','Compare the designs in Trust No One by name and artwork. Two entries are called Eagle. Open either design to check its reference before choosing.',item('tattoo_unlock'),'designs');
for(const design of designs){
  const code=design.id.split('_').at(-1);
  add(design.id,'Trust No One · design '+code,design.name==='Eagle'
    ? 'Two Eagle designs share this name. Check the artwork for records 5 and 9 side by side before selecting one. The reference numbers identify designs, not unlock levels.'
    : 'Find '+design.name+' in the Trust No One collection below. Match the artwork in the tattoo preview and check the unlock condition there. The reference number does not indicate a required level.',item('tattoo_set_0'),'designs');
}


const choices = new Map<string,string[]>([
  ['cargo_bush_growing_1',['bush_growing_1','bush_growing_2','bush_growing_3']],
  ['cargo_bush_mature_1',['bush_mature_1','bush_mature_2','bush_mature_3']],
  ['cargo_statue',['cargo_statue_1','cargo_statue_2','cargo_statue_3','cargo_statue_4']],
  ['bolt_cutter_1',['bolt_cutter','super_bolt_cutter']],
]);
for(const id of choices.keys()){
  if(id==='bolt_cutter_1')continue;
  const statue=id==='cargo_statue';
  add(id,statue?'Statue variants':'Growing stage',statue?
    'All four Golden Statue references have the same base payout. Check that the statue is loaded as cargo before heading to the exchange.':
    'Match the growth stage and rarity to your cargo. Compare the different payouts below before deciding when to sell.',statue?exchange:farm,'cargo');
}
for(const [id,key] of cargoLinks){
  const entry=itemById.get(key)!;
  if(entry.channel!=='cargo'||entry.name!==catalogItems.find(x=>x.id===id)?.name)throw Error('Check cargo identity '+id);
  const crystal=key.includes('crystal'), reagent=key.includes('reagents');
  add(id,entry.rarity+' cargo',key.includes('cash_bag')?
    'Match the exact bag name. The Bank Money Bag and Closed Money Bag have different payouts. Reserve a cargo slot and take the bag to a Smuggler.':
    crystal||reagent?'Check the stage and rarity before selling. Compare the immediate cargo payout with your next production batch.':
    'Match the cargo label before loading. Reserve a separate cargo slot and check the Smuggler’s offer at your Notoriety level.',crystal||reagent?lab:exchange,'cargo');
}

const ammoClasses=new Map(Object.entries({rifle_ammo_1:'rifle',shotgun_ammo_1:'shotgun',mp_ammo_1:'smg',pistol_ammo_1:'pistol'}));
for(const [id,family] of ammoClasses){
  const row=itemById.get(id)!;
  const gun=weaponCatalog.find(w=>w.classId===family&&w.mk===1)!;
  add(id,gun.classLabel+' · magazine planning',
    'For example, a '+gun.name+' magazine holds '+gun.magazine+' rounds. Two refills take '+(2*gun.magazine)+' rounds and cost '+money(row.buyPrice!*gun.magazine*2)+' at the unit reference. Check the ammo label on your weapon before buying.',
    ['Check '+gun.name+' stats','/items/'+gun.catalogId+'/'],'ammo');
}

const snapshot=archive.at(-1)!;
const archived=new Map(snapshot.items.map(i=>[i.id,i]));
const crateIds=['collection_reward_cargo_0','collection_reward_cargo_14','collection_reward_cargo_24'];
for(const id of ['collection_reward_cargo',...['2','3','4'].map(n=>'collection_reward_cargo_'+n)])choices.set(id,crateIds);
const crateMismatch=new Set(['collection_reward_cargo_3','collection_reward_cargo_4']);
for(const id of crateMismatch){
  add(id,'Collection reward','Check the reward on the completed set. The archived ID belongs to a basic crate in the set table. Use the named reward below for your sale.', ['Select your collection','/tools/collection-calculator/'],'crate');
}

export function contextFor(i:CatalogItem){
  const id=i.id, note=notes.get(id), ammo=ammoClasses.has(id);
  const record=archived.get(id);
  const direct=itemById.get(cargoLinks.get(id)??id);
  const matched=record?.slug===i.slug && (record.faceValue!=null||record.baseSale!=null);
  const mismatch=crateMismatch.has(id);
  const tier=mismatch?crateIds.map(key=>itemById.get(key)!).find(v=>v.name===i.name):undefined;
  const tool=tier??direct;
  const cash=record?.faceValue!=null;
  const value=mismatch?tier?.sellBase:ammo?direct?.buyPrice:cargoLinks.has(id)?direct?.sellBase:
    matched&&!weaponByCatalogId.has(id)&&i.priceMin===null&&i.priceMax===null?record.faceValue??record.baseSale:null;
  const source=matched&&!mismatch?displayDate(snapshot.date)+' · Build '+snapshot.build:'Build '+toolData.build;
  const label=ammo?'Purchase reference / round':cash?'Cash face value':tool?.channel==='cargo'?'Smuggler · base payout':'Fence · base sale';
  const detail=ammo?'One full stack holds '+tool!.stack+' rounds in one cell. At the unit reference that costs '+money(tool!.stack*value!)+'. No resale estimate.':
    cash?'Enter the amount you picked up. Cash keeps its face value at every Notoriety level.':
    mismatch?'Reference for the named reward. See the separate archived record below.':
    tool?.channel==='cargo'?'At Notoriety 1. Cargo uses its own vehicle slots and bonus.':
    'At Notoriety 1 before bonuses. This is the sale reference. No listed range is available.';
  const options=choices.get(id)?.map(k=>itemById.get(k)!)??[];
  const quote=value!=null?{value,label,detail,source,tool}:undefined;
  const projectArt=Object.hasOwn(projects,id)?projectsById.get(projects[id][0])?.art:undefined;
  return {note,quote,ammo,options,mismatch,projectArt};
}

export const categoryGuides: Record<string,{title:string; intro:string; action:Step; tip:string}> = {
 npc:{title:'ROB RUN NPC Guide – Contacts, Services & Locations',intro:'Find a contact by building or service. For trades, check the required items and their condition before travelling.',action:trade,tip:'For an exchange at the motel, start with Lenny. For a deposit, check the Bank Employee entry. A building reference can help you plan a route without predicting an NPC’s current position.'},
 furniture:{title:'ROB RUN Furniture & Objects – Where to Search and Interact',intro:'Identify containers, doors and controls. Open an object for the interaction to check and a related map or guide.',action:containers,tip:'A fixed safe stays in the building. If you can carry a safe as cargo, use its exact name to check the Smuggler payout. A container marker cannot guarantee its contents.'},
 workbenches:{title:'ROB RUN Workbenches – Equipment Slots & Upgrades',intro:'Match an equipment slot to the device that fits it. Check the host building before buying or researching an upgrade.',action:base,tip:'Start with the Cargo Workbench to open compatible crates or the Contraband Workbench to repack cargo. Check the equipment position in your structure plan before budgeting the device.'},
};
