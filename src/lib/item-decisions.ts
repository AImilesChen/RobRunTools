import {weaponByCatalogId,weaponCatalog} from './weapon-catalog';
import {collections} from './collections';
import {catalogItems,type CatalogItem} from './catalog-items';
import {itemById} from './tool-data';
import {families} from './vehicle-budget.mjs';

// Only compare explicit catalogue identities. A matching display name is insufficient.
export function alternatives(item:CatalogItem) {
  const ids=new Set<string>();
  const add=(id:string)=>{if(id!==item.id)ids.add(id)};
  const weapon=weaponByCatalogId.get(item.id);
  if(weapon){
    const candidates=weaponCatalog.filter(w=>w.id!==weapon.id && (w.classId===weapon.classId || (weapon.id==='m249_m2' && w.id==='srreaper_m3')));
    candidates.sort((a,b)=>Number(b.family===weapon.family)-Number(a.family===weapon.family) || Math.abs(a.range-weapon.range)-Math.abs(b.range-weapon.range));
    const seen=new Set<string>();
    const related:CatalogItem[]=[];
    for(const w of candidates){
      if(w.family!==weapon.family&&seen.has(w.family))continue;
      const card=catalogItems.find(p=>p.id===w.catalogId);
      if(!card)continue;
      seen.add(w.family);
      related.push({...card,rarity:w.rarity,priceMin:card.priceMin??w.sellBase,priceMax:card.priceMax??null});
      if(related.length===4)break;
    }
    return related;
  }
  const tool=itemById.get(item.id);
  const part=families.find(f=>f.parts.includes(item.id));
  for(const set of collections) if(set.parts.some(p=>p.id===item.id))
    for(const p of set.parts) if(p.url)add(p.url.split('/')[2]);
  if(part)part.parts.forEach(add);
  if(['egg_faberge_1','gold_bar_1'].includes(item.id))['egg_faberge_1','gold_bar_1'].forEach(add);
  if(['cargo_safe','cargo_safe_legendary'].includes(item.id))['cargo_safe','cargo_safe_legendary'].forEach(add);
  const stem=(id:string)=>id.replace(/_m\d+$/,'').replace(/_?\d+(_full|_cumulative)?$/,'');
  const peers=catalogItems.filter(p=>p.category===item.category && p.id!==item.id && !['vendor_card','vendor_tree_unknown_item'].includes(p.id));
  for(const p of peers) if(stem(p.id)===stem(item.id))add(p.id);
  if(/^action_camera_[123]_full$/.test(item.id)){
    ['usb_1_full','drill_1','decoder_2'].forEach(add);
  }
  if(tool?.sellBase && tool.width && tool.height && item.category!=='vehicles' && !part) {
    const matches=peers.filter(p=>{
      const other=itemById.get(p.id);
      return other?.sellBase && other.width===tool.width && other.height===tool.height && other.category===tool.category && other.channel===tool.channel;
    });
    const delta=(p:CatalogItem)=>Math.abs(itemById.get(p.id)!.sellBase!-tool.sellBase!);
    matches.sort((a,b)=>delta(a)-delta(b)).forEach(p=>add(p.id));
  }
  return [...ids].map(id=>catalogItems.find(p=>p.id===id)).filter((p):p is NonNullable<typeof p>=>!!p).slice(0,4);
}

export const taskHints:Record<string,string>={
 yacht_key_1:'Treat this as loot for the Fence. No matching yacht door or boarding action is documented for this key. Keep a free 2 × 2 square and compare the offer before you sell.',
 room_key_1:'Read the location on the key before travelling. Check the room and district against the map. Another shop with the same name may use a different key.',
 safe_key_1:'Check the named safe in the description. A Portable Safe you carry as cargo goes to a Smuggler. Carrying a Safe Key does not increase its payout.',
 vip_key_1:'Match the building on the card. The Police Station armory and the Bank gold vault have their own ID Cards. Check those requirements before packing this card.',
 drill_1:'Take the Drill to the main vault at Looty Bay Bank. For the inner gold vault, bring the Bank Gold Vault ID Card as well.',
 mini_drill_1:'Use a Mini Drill for safe locks. For the bank’s main vault, pack a full-size Drill instead.',
 glass_cutter_1:'Reserve the Glass Cutter for the Art Gallery exhibit. If you still need one, check the full Code Tablets in your inventory first.',
 storage_lockpick_1:'Check the storage prompt before committing the tool. Keep a separate plan for vehicle trunks and named doors.',
 lockpick_1:'Read the lock prompt first. A keycard room or bank vault has its own access requirement.',
 car_police_radio_1:'This is the vehicle upgrade. Select the Police radio under Utility when budgeting a car. Check the Legendary label before using the price.',
 police_radio_1:'This is the Epic radio. The Legendary car upgrade has its own budget and a different sale price.',
 auto_flipper_1:'Check the Grand Hotel showroom before packing a Jammer. The locked room has a separate keycard requirement.',
 decoder_1:'Three Uncommon Decoders plus $10,000 buy one Epic Decoder at the motel. Check your count before selling a spare.',
 decoder_2:'Compare the two motel routes. A full Epic Action Camera saves the cash payment but uses the camera needed for a Drill.',
 decoder_3:'The two reviewed motel trades produce an Epic Decoder. Do not use those recipes to budget for this Legendary one.',
 settlement_sale_1:'Match the settlement document to the plot sign before paying. Keep the land requirement separate from the cost of your first building.',
 evict_plot_1:'Check the current settlement rules before saving Decoders. The reported Eviction Right exchange is suspended in this reference.',
 grenade_launcher_shell_1:'Check the ammo requirement on your launcher. Use the stack limit below when reserving bag space for a refill.',
 armor_plate_1:'Compare the space for spare plates with the room left for medical supplies. A plate and a wearable vest have separate entries.',
 car_suspension_1:'Match the Brake Rotor tier before budgeting a purchase. The Racing Rotor has its own price and is the rotor offered in the current build planner.',
};
export const categoryAdvice:Record<string,[string,string,string,string]>={
 valuables:['Which loot should you keep?','Check your Collection Table first. Save the pieces you still need and compare the value of your spares by the space they occupy.','Check a collection','/tools/collection-calculator/'],
 cargo:['Bag or cargo slot?','A Portable Safe needs a vehicle cargo slot. Small items such as Crystalline Powder use a bag cell. Check the buyer on each detail page before routing your sale.','Find a Smuggler','/map/#types=s-cargo-exchange&tab=points'],
 weapons:['Which weapon fits the run?','Compare range and magazine size before buying. Test armor and distance in the comparison tool. Trinkets are listed separately from weapon stats.','Compare weapons','/tools/weapon-compare/'],
 vehicles:['Buying or selling?','Check the purchase budget before choosing a vehicle. The sale figures on an item card do not include research. Compare trunk cells and cargo capacity separately.','Compare vehicles','/rankings/vehicles/'],
 keys:['Which lock matches?','Read the building and room on the key. Keep the Bank Gold Vault ID Card for the inner vault. A Yacht Key is valuable loot for the Fence.','Check bank access','/locations/looty-bay-bank/'],
 armor:['How much protection do you get?','Compare capacity and resistance together. Heavy and Bastion each have 100 capacity but differ in resistance and replacement cost.','Compare Bastion','/items/vest5_m1/'],
 'car-upgrades':['What fits the vehicle?','Choose the car before the upgrade. Trunk bags add rows for items. Racks require a rack position and add space for separate cargo.','Check the slots','/tools/vehicle-calculator/'],
 laboratory:['When should you trade Decoders?','Compare three Uncommon Decoders and cash against a full Epic Action Camera. Both routes lead to an Epic Decoder.','Check both routes','/barter/?want=decoder_2'],
 constructions:['What should you budget?','Choose an installation position first. Deduct completed research and equipment already owned from the project budget.','Check a project','/base-building/'],
 'cumulative-items':['Is the item full?','Match the state on the item. A full USB and a partly filled USB have separate values. Check the full version before planning a Drill exchange.','Identify your USB','/guides/usb-hacking-tool/'],
 medical:['What should you carry?','Choose a healing item for the situation. Check how to use it in the field, then plan a separate cabinet for your base.','Compare healing options','/guides/how-to-heal/'],
 other:['Object or loot?','Use the interaction notes for objects and the design reference for tattoos. Only budget a sale when a buyer and payout are shown.','Compare tattoo designs','/items/tattoo_set_0/'],
 'breaking-tools':['Which tool opens the target?','Pack a Drill for the bank vault, a Mini Drill for safe locks or a Glass Cutter for the gallery exhibit. Check barter ingredients before buying.','Find a trade','/barter/'],
 house:['Which structure fits?','Start with the plot, then compare the equipment positions in each structure. Reserve a position for each bench you plan to install.','Plan your first base','/guides/first-base/'],
 documents:['Which document do you need?','Read the district and document requirement on the rental sign. Budget the building separately after securing the plot.','Check plot requirements','/guides/first-base/'],
 tools:['Which version should you pack?','Check the rarity of the Police Radio. Only the Legendary vehicle version goes into the car budget. For the showroom, check the Jammer.','Review the hotel kit','/locations/grand-hotel/#kit'],
 'weapon-maintenance':['Keep or sell spare supplies?','Check the required grade before using supplies. Reserve any Collection Table ingredients, then compare how much room the remaining stacks take.','Plan the bag','/tools/inventory/'],
 ammo:['How many rounds fit?','Match the weapon class and magazine first. Use the round price and stack size on the item page to budget reloads.','Check magazine sizes','/rankings/weapons/'],
 grenades:['How much room is left?','Choose supplies for your route, then pack a full stack alongside ammunition and healing items. Check the actual grid before adding more.','Test your kit','/tools/inventory/'],
 protection:['What will it cost to install?','Look up the protection project and its prerequisites. Separate one-time research from the cost of replacing a unit.','Compare base projects','/base-building/']
};


// Compare a single available rectangle, using full stacks on both sides.
// Restrict the comparison to ordinary sale loot, never keys or equipment.
const valuables=catalogItems.filter(i=>i.category==='valuables')
  .map(i=>itemById.get(i.id)).filter((v):v is NonNullable<typeof v>=>!!v && v.category==='Sell'
    && v.channel==='goods' && v.available!==false && !!v.sellBase && !!v.url && !!v.art);
export function sameSpaceChoice(id:string){
  const v=valuables.find(a=>a.id===id);
  if(!v)return;
  const total=v.sellBase!*v.stack;
  const choices=valuables.filter(a=>a.id!==id && a.width===v.width && a.height===v.height)
    .map(a=>({other:a,difference:a.sellBase!*a.stack-total}))
    .filter(a=>a.difference!==0).sort((a,b)=>Math.abs(a.difference)-Math.abs(b.difference));
  return choices[0];
}
