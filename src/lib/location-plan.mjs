import {locationProfiles} from './location-profiles.mjs';
import {normalizeEntries,saleEstimate} from './tool-engine.mjs';
export const LOCATION_PREPARATION_KEY='rr_location_preparation_v1';
const object=value=>value&&typeof value==='object'&&!Array.isArray(value);

export function cleanLocationPreparation(raw,byId){
 if(!object(raw)||!Object.hasOwn(locationProfiles,raw.id))throw Error('Unknown location preparation.');
 const profile=locationProfiles[raw.id];
 const lootIds=new Set(profile.loot.map(r=>r.id)),kitIds=new Set(profile.kit.map(r=>r.id));
 if(!Array.isArray(raw.entries)||!Array.isArray(raw.kit)||raw.entries.length>profile.loot.length||raw.kit.length>profile.kit.length)throw Error('The preparation has too many entries.');
 const entries=normalizeEntries(raw.entries,byId);
 if(entries.length!==raw.entries.length||entries.some(r=>!lootIds.has(r.id)))throw Error('The preparation contains an unrelated or repeated reward.');
 const kit=normalizeEntries(raw.kit,byId).map(r=>({...r,ready:raw.kit.find(k=>k.id===r.id)?.ready}));
 if(kit.length!==raw.kit.length||kit.some(r=>!kitIds.has(r.id)||typeof r.ready!=='boolean'))throw Error('The preparation contains an unrelated, repeated or invalid tool.');
 if(!Number.isSafeInteger(raw.updated)||raw.updated<0||raw.updated>4102444800000)throw Error('The preparation date is invalid.');
 return {id:raw.id,entries,kit,updated:raw.updated};
}
export function cleanLocationPreparations(raw,byId){
 if(!Array.isArray(raw)||raw.length>Object.keys(locationProfiles).length)throw Error('Saved location preparations could not be read.');
 const rows=raw.map(r=>cleanLocationPreparation(r,byId));
 if(new Set(rows.map(r=>r.id)).size!==rows.length)throw Error('Saved preparations contain duplicate locations.');
 return rows;
}
export function locationTotals(preparation,byId,levels){
 return saleEstimate(preparation.entries,byId,1,levels);
}
export function upsertLocationToolPlan(rows,preparation,kind,name){
 if(!Array.isArray(rows)||rows.length>12||rows.some(r=>!object(r)||typeof r.id!=='string'||typeof r.name!=='string'||!object(r.plan)||r.plan.kind!==kind))throw Error('Saved tool plans could not be read. Existing records were kept.');
 const entries=(kind==='loot'?preparation.entries:preparation.kit).map(({id,qty})=>({id,qty}));
 const id='location-'+preparation.id+'-'+kind;
 if(!entries.length)return rows.filter(r=>r.id!==id);
 if(rows.length>=12&&!rows.some(r=>r.id===id))throw Error('This tool already has 12 saved plans. Manage saved plans in Dashboard before adding another.');
 const plan={version:2,kind,entries,settings:kind==='inventory'?{container:'no-bag'}:{level:1},...(kind==='inventory'?{placements:[]}:{} )};
 return [...rows.filter(r=>r.id!==id),{id,name:(name+(kind==='inventory'?' · kit':' · loot')).slice(0,60),updated:preparation.updated,plan}];
}
export function writeLocationUpdates(storage,updates){
 const before=Object.keys(updates).map(key=>({key,value:storage.getItem(key)}));
 try{for(const [key,value] of Object.entries(updates))storage.setItem(key,JSON.stringify(value));}
 catch{
  let failed=false;
  for(const row of before)try{if(row.value===null)storage.removeItem(row.key);else storage.setItem(row.key,row.value);}catch{failed=true;}
  throw Error(failed?'Saving failed and some records could not be restored. Keep this page open and export stored data from Dashboard.':'This browser could not save. Previous records were restored; your current selections are still on this page.');
 }
}
