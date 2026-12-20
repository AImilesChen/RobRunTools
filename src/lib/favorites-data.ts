import {catalogItems,catalogItemArt} from './catalog-items';
import {toolItems,toolWeapons,toolData} from './tool-data';
import {cargoLinks} from './catalog-cargo';
import {primaryPuzzle,puzzleCatalogId} from './puzzle';
import {weaponCatalog} from './weapon-catalog';
const byCatalog=new Map(toolItems.filter(i=>i.catalogId).map(i=>[i.catalogId,i]));
const byToolId=new Map(toolItems.map(i=>[i.id,i]));
const byWeaponCatalog=new Map<string,(typeof toolWeapons)[number]&{aliases:string}>(weaponCatalog.map((i:any)=>[i.catalogId,i] as const));
const packGroups=new Set(['Armor','ArmorPlate','Medicine','Backpack','Belt','Ammo','Grenade','Consumable']);
export const favoriteRecords=catalogItems.map(i=>{
 const key=i.id===puzzleCatalogId?primaryPuzzle.id:i.id==='collection_reward_cargo_3'?'collection_reward_cargo_14':i.id==='collection_reward_cargo_4'?'collection_reward_cargo_24':cargoLinks.get(i.id);
 const item=key?byToolId.get(key):byCatalog.get(i.id)??byToolId.get(i.id),weapon=byWeaponCatalog.get(i.id);
 const art=weapon?.art||item?.art||catalogItemArt(i,true)?.src||null;
 const group=weapon?'Weapons':item?.category==='Sell'?'Loot':item&&packGroups.has(item.category)?'Gear':item&&['KeyWarehouse','KeyContainer','Cumulative','Lockpick','BoltCutter'].includes(item.category)?'Keys & tools':'Other';
 const sellBase=item?.sellable&&item.available!==false?item.sellBase:null,area=item?.width&&item.height?item.width*item.height:null;
 return {id:i.id,name:i.name,category:i.categoryName,rarity:i.rarity||'none',group,art,url:'/items/'+i.slug+'/',toolId:item?.id||null,weaponId:weapon?.id||null,sellBase,buyPrice:item?.buyPrice??null,perCell:sellBase!=null&&area?sellBase/area:null,width:item?.width??null,height:item?.height??null,stack:item?.stack??null,aliases:weapon?.aliases||item?.sourceId||'',available:item?.available!==false};
});
export const favoritesPayload={records:favoriteRecords,items:toolItems.map(({id,available,category,channel,width,height,stack,sellBase,sellable})=>({id,available,category,channel,width,height,stack,sellBase,sellable})),weapons:toolWeapons.map(({id})=>({id})),levels:toolData.levels};
