import {validQty,saleEstimate} from './tool-engine.mjs';
import {workspaceUrl} from './workspace-state.mjs';
import {canonicalItemId} from './item-route-aliases.mjs';
export const favoriteLimit=2000, backupByteLimit=200000;
export function cleanFavoriteIds(raw){
 if(!Array.isArray(raw)||raw.length>favoriteLimit||raw.some(id=>typeof id!=='string'||!id||id.length>160))throw new Error('Favorites must contain up to 2,000 item IDs.');
 return [...new Set(raw.map(canonicalItemId))];
}
export function normalizeFavoriteDates(entries){
 const dates=new Map();
 for(const [id,value] of entries){
  const canonical=canonicalItemId(id),previous=dates.get(canonical);
  if(!previous||Date.parse(value)>Date.parse(previous))dates.set(canonical,value);
 }
 return Object.fromEntries(dates);
}
export function parseFavoriteBackup(text,current=[],known=new Set()){
 if(new TextEncoder().encode(text).length>backupByteLimit)throw new Error('Choose a JSON backup smaller than 200 KB.');
 let raw;try{raw=JSON.parse(text);}catch{throw new Error('This file is not valid JSON. Your favorites were not changed.');}
 const ids=cleanFavoriteIds(Array.isArray(raw)?raw:raw?.version===1&&raw.kind==='robrun-favorites'?raw.ids:null);
 const added=ids.filter(id=>!current.includes(id)),duplicates=ids.length-added.length,unknown=ids.filter(id=>!known.has(id));
 return {ids,added,duplicates,unknown,merged:cleanFavoriteIds([...current,...ids])};
}
export const favoriteBackup=ids=>JSON.stringify({version:1,kind:'robrun-favorites',ids:cleanFavoriteIds(ids)},null,2);
export function filterFavorites(records,state,meta={}){
 const tokens=String(state.q||'').toLowerCase().trim().split(/\s+/).filter(Boolean);
 const result=records.filter(i=>tokens.every(t=>(i.name+' '+i.id+' '+(i.aliases||'')).toLowerCase().includes(t))&&(!state.category||state.category==='all'||i.group===state.category)&&(!state.rarity||state.rarity==='all'||i.rarity===state.rarity));
 const name=(a,b)=>a.name.localeCompare(b.name,'en')||a.id.localeCompare(b.id,'en');
 return result.sort((a,b)=>{
  if(state.sort==='recent'){const x=Date.parse(meta[a.id]||'')||0,y=Date.parse(meta[b.id]||'')||0;return y-x||name(a,b);}
  const key={sale:'sellBase',space:'perCell'}[state.sort];if(!key)return name(a,b);
  if(a[key]==null&&b[key]==null)return name(a,b);if(a[key]==null)return 1;if(b[key]==null)return -1;return b[key]-a[key]||name(a,b);
 });
}
const personalCategories=new Set(['Sell','KeyWarehouse','KeyContainer','Cumulative','Consumable','Armor','Medicine','Belt','Ammo','Grenade','Backpack','ArmorPlate','Lockpick','VideoCard','Cash','PoliceBadge','PoliceRadio','BoltCutter','AssaultRifle','Smg','Shotgun','Handgun']);
export const canPackFavorite=i=>i?.available!==false&&personalCategories.has(i?.category)&&i.channel!=='cargo'&&Number.isInteger(i.width)&&i.width>0&&Number.isInteger(i.height)&&i.height>0&&Number.isInteger(i.stack)&&i.stack>0;
export function favoriteToolPlan(entries,records,items,weapons,levels,kind,level=1){
 if(!entries.length||entries.length>64)throw new Error('Select between 1 and 64 item types.');
 const seen=new Set(),mappedSeen=new Set(),accepted=[],skipped=[];
 for(const row of entries){
  if(!validQty(row.qty)||seen.has(row.id))throw new Error('Use distinct items and whole quantities from 1 to 1,000,000.');seen.add(row.id);
  const record=records.get(row.id),item=items.get(record?.toolId),weapon=weapons.get(record?.weaponId);let reason='';
  if(kind==='weapons'){if(!weapon)reason='No supported weapon comparison record.';else if(row.qty!==1)reason='Weapon comparisons use one of each weapon.';}
  else if(!item||item.available===false)reason='No available tool record.';
  else if(kind==='inventory'&&!canPackFavorite(item))reason='Not a supported personal inventory item, or size is unknown.';
  else if((kind==='sale'||kind==='loot')&&(!item.sellable||!Number.isFinite(item.sellBase)))reason='No supported sale value.';
  const mappedId=kind==='weapons'?weapon?.id:item?.id;
  if(!reason&&mappedSeen.has(mappedId))reason='This tool record is already included through another saved ID.';
  if(reason)skipped.push({id:row.id,name:record?.name||row.id,reason});else{mappedSeen.add(mappedId);accepted.push({id:mappedId,qty:row.qty});}
 }
 if(kind==='weapons'&&(accepted.length<2||accepted.length>4))return {accepted,skipped,url:null,error:'Choose two to four supported weapons, one of each.'};
 if(!accepted.length)return {accepted,skipped,url:null,error:'None of the selected items supports this tool.'};
 const settings=kind==='weapons'?{distance:30,aim:'body',armor:'none',mode:accepted.length===2?'combat':'stats'}:kind==='inventory'?{container:'no-bag'}:{level:Number(level)};
 if((kind==='sale'||kind==='loot')&&!levels.some(x=>x.level===Number(level)))throw new Error('Choose Notoriety 1 to 5.');
 const plan={version:2,kind,entries:accepted,settings,...(kind==='inventory'?{placements:[]}: {})};
 const estimate=kind==='sale'||kind==='loot'?saleEstimate(accepted,items,level,levels):null;
 return {accepted,skipped,url:workspaceUrl(plan),plan,estimate,error:''};
}
