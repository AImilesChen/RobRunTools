import {saleEstimate,normalizeEntries,validQty} from './tool-engine.mjs';

export const rankingPageSize=25;
export const rankingPaths={overview:'/rankings/',value:'/rankings/item-value/',space:'/rankings/value-per-slot/',weapons:'/rankings/weapons/'};
export const rankingPageUrl=(board,page=1)=>rankingPaths[board]+(page>1?`page/${page}/`:'');
export const eligibleLoot=i=>i.available!==false&&i.sellable===true&&i.channel==='goods'&&i.category==='Sell';
const labelCategory={'Weapons':'Weapon-related loot','Cargo':'Cargo-related loot','Weapon Maintenance':'Weapon maintenance','Breaking Tools':'Breaking tools'};
export function buildLootRankings(items,catalog=[]){
 const old=new Map(catalog.map(i=>[i.id,i]));
 return items.filter(eligibleLoot).map(i=>{
  const entry=old.get(i.catalogId),category=entry?.categoryName||(i.id.startsWith('cargo_manifest_')?'Documents':i.id.startsWith('bush_')?'Other':'Valuables');
  const area=Number.isInteger(i.width)&&i.width>0&&Number.isInteger(i.height)&&i.height>0?i.width*i.height:null;
  const variant=!i.catalogId;
  return {...i,name:variant?`${i.name} · ${i.rarity[0].toUpperCase()+i.rarity.slice(1)}`:i.name,
   categoryLabel:labelCategory[category]||category,area,favoriteId:i.catalogId||i.id,
   url:`/items/${entry?.slug||i.catalogId||i.id}/`};
 });
}
export function priceAt(item,qty,level,levels){
 if(!Number.isFinite(item.sellBase)||item.sellBase<0)return null;
 return saleEstimate([{id:item.id,qty}],new Map([[item.id,item]]),level,levels).total;
}
export function metricRows(items,state,levels,weapon=false){
 if(weapon)return items.map(w=>({...w,metric:w[{dps:'dps',damage:'shot',range:'range',rpm:'rpm',magazine:'magazine'}[state.sort]||'dps'],metricLabel:{dps:'Full-hit DPS',damage:'Damage / shot',range:'Full damage to',rpm:'RPM',magazine:'Magazine'}[state.sort]||'Full-hit DPS'}));
 return items.map(i=>{
  const sale=priceAt(i,1,state.level||1,levels),stackTotal=Number.isSafeInteger(i.stack)&&i.stack>0?priceAt(i,i.stack,state.level||1,levels):null;
  const single=i.area&&sale!==null?sale/i.area:null,full=i.area&&stackTotal!==null?stackTotal/i.area:null;
  const metric=state.sort==='space'?(state.stackMode==='full'?full:single):state.sort==='stack'?full:state.sort==='size'?i.area:state.sort==='capacity'?i.stack:sale;
  return {...i,sale,single,full,stackTotal,metric};
 });
}
export function rankItems(items,state,levels,favorites=[],weapon=false){
 const tokens=String(state.q||'').toLowerCase().trim().split(/\s+/).filter(Boolean);
 const highest=new Map();if(weapon)for(const w of items)highest.set(w.family,Math.max(highest.get(w.family)||0,w.mk));
 return metricRows(items,state,levels,weapon).filter(i=>
  tokens.every(t=>(i.name+' '+i.id+' '+(i.aliases||'')).toLowerCase().includes(t))&&
  (!state.category||state.category==='all'||i.categoryLabel===state.category)&&
  (!state.rarity||state.rarity==='all'||i.rarity===state.rarity)&&
  (!state.size||state.size==='all'||(state.size==='1'?i.area===1:state.size==='2'?i.area===2:i.area>=3))&&
  (!state.stackable||i.stack>1)&&(!state.favorites||favorites.includes(i.favoriteId))&&
  (!weapon||!state.mk||state.mk==='all'||(state.mk==='latest'?i.mk===highest.get(i.family):i.mk===Number(state.mk)))&&
  (state.sort==='name'||Number.isFinite(i.metric))
 ).sort((a,b)=>{
  const order=a.name.localeCompare(b.name,'en')||a.id.localeCompare(b.id,'en');
  if(state.sort==='name')return order*(state.dir==='desc'?-1:1);
  if(a.metric==null&&b.metric==null)return order;if(a.metric==null)return 1;if(b.metric==null)return -1;
  return (a.metric-b.metric)*(state.dir==='asc'?1:-1)||order;
 });
}
export function changeRankingSelection(entries,id,qty,byId,weapon=false){
 if(!byId.has(id))throw new Error('This item is unavailable.');
 if(!validQty(qty))throw new Error('Use a whole quantity from 1 to 1,000,000.');
 const old=entries.find(e=>e.id===id);
 if(!old&&entries.length>=(weapon?4:64))throw new Error(weapon?'Choose up to four weapons.':'Choose up to 64 item types.');
 return normalizeEntries(old?entries.map(e=>e.id===id?{id,qty:weapon?1:qty}:e):[...entries,{id,qty:weapon?1:qty}],byId);
}
export function rankingPlan(entries,byId,kind,level=1,container='no-bag'){
 const rows=normalizeEntries(entries,byId);if(!rows.length)throw new Error('Select an item first.');
 if(kind==='weapons'){
  if(rows.length<2||rows.length>4)throw new Error('Select two to four weapons to compare.');
  return {version:2,kind,entries:rows.map(r=>({...r,qty:1})),settings:{distance:30,aim:'body',armor:'none',mode:rows.length===2?'combat':'stats'}};
 }
 return {version:2,kind,entries:rows,settings:kind==='inventory'?{container}:{level:Number(level)},...(kind==='inventory'?{placements:[]}: {})};
}
