import type {CatalogItem} from './catalog-items';
import {catalogItemArt} from './catalog-items';
import {contextFor} from './catalog-context';
import {puzzleCatalogId,primaryPuzzle,puzzleSearchAliases} from './puzzle';
import {projectsByPath} from './base-projects';
import {collections} from './collections';
import {offers} from './barter';
import {vehicles} from './vehicle-rankings';
import {itemById,toolData} from './tool-data';
import {formatValue as money} from './item-value';
import {saleEstimate} from './tool-engine.mjs';
import {workspaceUrl} from './workspace-state.mjs';

export const directories = {
  valuables: {
    intro:'Check what your loot is worth, which pieces complete a set and what to sell at the Fence.',
    title:'Find a valuable', filters:['All','Collections','Barter','Sellable'],
    options:['Featured','Highest value','Value per cell','Name A–Z'],
    first:['egg_faberge_1','ring_7','vinyl_2','baseball_card_1','usb_1_full','action_camera_2_full','gold_bar_1','perfume_4'],
    hero:['gold_bar_1','egg_faberge_1','ring_7'], action:['Check a set','/tools/collection-calculator/'],
  },
  cargo: {
    intro:'Check what fits in your vehicle and how much the Smuggler will pay for your haul.',
    title:'Cargo directory', filters:['All','Vehicle cargo','Bag items','Facilities'],
    options:toolData.levels.map(l=>'Notoriety '+l.level).reverse(),
    first:['cargo_safe_legendary','cargo_safe','bank_cargo_cashbag','cargo_electronics','cargo_cashbag','lab_crystal_3'],
    hero:['cargo_safe','cargo_safe_legendary','bank_cash_bag'], action:['Estimate a sale','/tools/sale-calculator/'],
  },
  vehicles: {
    intro:'Compare purchase prices, trunk space and cargo slots. See what your first car will cost with research.',
    title:'Vehicle directory', filters:['All','Budget planner','Other records'],
    options:['Lowest buy price','Highest buy price','Largest trunk','Most cargo slots','Name A–Z'],
    first:vehicles.filter(v=>v.type==='car').sort((a,b)=>a.price!-b.price!).map(v=>v.id),
    hero:[], action:['Plan my build','/tools/vehicle-calculator/'],
  }
};
export type Directory = keyof typeof directories;
export function isDirectory(s:string):s is Directory {return Object.hasOwn(directories,s)}
export const collectionLink=(id:string)=>'/tools/collection-calculator/?set='+id+'#collection-workbench';
export const safeIds=['cargo_safe','cargo_safe_legendary'];
export const safeSaleUrl=workspaceUrl({version:2,kind:'sale',entries:safeIds.map(id=>({id,qty:1})),settings:{level:5}})+'#tool-workspace';
export function offersAtLevels(ids:string[]) {
  return toolData.levels.map(({level})=>saleEstimate(ids.map(id=>({id,qty:1})),itemById,level,toolData.levels).total);
}
const featuredActions: Record<string, [string,string]>={
  egg_faberge_1:['Compare Gold Bars','#space'],
  gold_bar_1:['Compare BIG EGG','#space'],
  usb_1_full:['Drill exchange','/barter/?want=drill_1'],
  action_camera_2_full:['Decoder or Drill','/barter/?have=action_camera_2_full'],
};
const saleLabels:Record<string,string>={ring_7:'Estimate ring value',vinyl_2:'Estimate disc value'};
const specialNames:Record<string,string>={
  lottery_ticket:'Lottery Ticket (unused)',cargo_exchange_workbench_upgrade_additional:'Cargo Slot · Repacking',
  cargo_open_workbench_upgrade_additional_slot_stat:'Cargo Slot · Opening',
  collection_reward_cargo:'Collection Crate · Reward',collection_reward_cargo_2:'Collection Crate · Record 2',
};
const facility=/^cargo_(charge|exchange|open)_workbench/;
const unpricedCargo=new Set(['cargo_box','cargo_weapon_box_1','cargo_contraband_bag_1','cargo_contraband_bag_2']);
export function directoryEntry(item:CatalogItem,slug:Directory) {
  const id=item.id, url='/items/'+item.slug+'/';
  const {note,quote,options,projectArt}=contextFor(item);
  // Reuse the detail page's reviewed aliases and named rewards. Never match by display name.
  const key=id===puzzleCatalogId?primaryPuzzle.id:id==='lottery_ticket'?'lottery_ticket_1':id;
  const model=quote?.tool??itemById.get(key);
  const price=model?.sellable && model.available!==false ? model.sellBase : null;
  const cells=model?.width && model.height ? model.width*model.height : null;
  const unit=price!=null && cells ? price/cells : null;
  const sets=collections.filter(set=>set.parts.some(p=>p.id===key));
  const trades=offers.filter(o=>key!=='cash_1' && o.ingredients.some(i=>i.item.id===key));
  const car=vehicles.find(v=>v.id===id && v.type==='car');
  const rarity=model?.rarity??item.rarity;
  const name=specialNames[id]??(item.name.includes(' · ')?item.name.split(' · ')[0]:item.name);
  const tags:string[]=[];
  if(slug==='valuables'){
    if(sets.length)tags.push('Collections');
    if(trades.length)tags.push('Barter');
    if(price!=null && model?.channel==='goods')tags.push('Sellable');
  } else if(slug==='vehicles')tags.push(car?'Budget planner':'Other records');
  else {
    if(facility.test(id)||id==='cargo_sell')tags.push('Facilities');
    if(model?.channel==='goods')tags.push('Bag items');
    if(model?.channel==='cargo'||options.length||unpricedCargo.has(id))tags.push('Vehicle cargo');
    if(!tags.length)throw new Error('Unclassified cargo '+id);
  }
  const set=sets[0];
  const action:[string,string]=featuredActions[id]??(
    set?['Check '+set.tier+' '+set.code,collectionLink(set.id)]:
    trades.length?['Check exchange','/barter/?have='+key]:
    price!=null && model?.channel==='goods'?[saleLabels[id]??'Estimate sale','/tools/sale-calculator/?add='+key+'&qty=1#tool-workspace']:
    [note?.step[0]??'View details',note?.step[1]??url]);
  const buyer=model?.channel==='goods'?'Fence':model?.channel==='cargo'||options.length?'Smuggler':'';
  const keywords=[name,item.name,item.nameRu,id,key,rarity,note?.kind,buyer,...tags,
    ...sets.map(s=>s.name+' '+s.tier+' '+s.code),...trades.map(t=>t.label),
    ...(id===puzzleCatalogId?puzzleSearchAliases:[])].filter(Boolean);
  const art=model?.art??catalogItemArt(item,true)?.src??projectArt??projectsByPath.get(url)?.art??(id==='cash_loot'?itemById.get('cash_1')?.art:null);
  return {id,name,url,rarity,price,unit,cells,model,art,car,action,tags,keywords,note,options};
}

export function cargoDetails(entry:ReturnType<typeof directoryEntry>){
  const {id,model,price,cells,options,note}=entry;
  // A named reward has a known tier. An unidentified crate or plant only has a range.
  const variants=price!=null && model?[model]:options;
  const amounts=variants.map(v=>offersAtLevels([v.id]));
  const prices=amounts.length?toolData.levels.map((_,n)=>{
    const values=amounts.map(a=>a[n]),lo=Math.min(...values),hi=Math.max(...values);
    return lo===hi?money(lo):money(lo)+'–'+money(hi);
  }):[];
  const space=cells?cells+' bag cell'+(cells===1?'':'s'):prices.length?'1 cargo slot':
    unpricedCargo.has(id)?'Cargo':'Facility';
  const project=projectsByPath.get(entry.url);
  const explanation=project?.price!=null?'Buy for '+money(project.price):note?.step[0]??'View details';
  return {space,prices,explanation,buyer:prices.length?(cells?'Fence':'Smuggler'):project?.vendors.join(', ')||'—'};
}
