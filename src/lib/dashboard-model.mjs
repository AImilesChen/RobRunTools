import {cleanFavoriteIds,normalizeFavoriteDates} from './favorites-model.mjs';
import {cleanWorkspace,workspacePaths} from './workspace-state.mjs';
import {cleanTimers,timerFromOpening,timerFromLifetime,stateId,DAY} from './server-timer.mjs';
import {validateMapNotes,mapNotesExport,mergeMapNotes} from './map-notes.mjs';
import {validateMapProgress,progressExport,mergeMapProgress,progressKey} from './map-progress.mjs';
import {cleanHistory,HISTORY_KEY,HISTORY_LIMIT} from './recent-history.mjs';
import {cleanDailyRecord,mergeDailyRecords} from './daily-model.mjs';
import {cleanLocationPreparations,LOCATION_PREPARATION_KEY} from './location-plan.mjs';

import {CYCLE_KEY,validateCycles} from './cycle-planner.mjs';

export const planKinds=Object.keys(workspacePaths);
export const moduleInfo={
  cycles:{key:CYCLE_KEY,label:'Seven-day cycle plans',empty:[]},
  favorites:{key:'rr_favorites',label:'Favorites',empty:[]},
  favoriteDates:{key:'rr_favorites_meta_v1',label:'Favorite save dates',empty:{}},
  loot:{key:'rr_tools_v2_loot',label:'Loot plans',empty:[]},
  sale:{key:'rr_tools_v2_sale',label:'Sale plans',empty:[]},
  inventory:{key:'rr_tools_v2_inventory',label:'Bag plans',empty:[]},
  weapons:{key:'rr_tools_v2_weapons',label:'Weapon plans',empty:[]},
  servers:{key:'rr_wipe_servers',label:'Saved servers',empty:[]},
  mainState:{key:'rr_wipe_main',label:'Selected server',empty:'',raw:true},
  notes:{key:'robrun.map-notes.v1',label:'Map notes',empty:mapNotesExport([])},
  places:{key:'robrun.map-progress.v1',label:'Saved map places',empty:progressExport([])},
  preparations:{key:LOCATION_PREPARATION_KEY,label:'Location preparations',empty:[]},
  history:{key:HISTORY_KEY,label:'Recently viewed',empty:[]},
  daily:{key:'rr_daily',label:'Daily challenge record',empty:{streak:0,total:0}},
  recentTools:{key:'rr_tools_recent_v1',label:'Recently used tools',empty:[]},
};
export const backupLimit=2*1024*1024;
const object=r=>r&&typeof r==='object'&&!Array.isArray(r);
const safeId=s=>typeof s==='string'&&/^[a-z\d_-]{1,80}$/i.test(s);
const date=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&new Date(s).toISOString().slice(0,10)===s;
export function dashboardContext(payload){
  return {...payload,items:new Map(payload.items.map(i=>[i.id,i])),weapons:new Map(payload.weapons.map(i=>[i.id,i])),knownFavorites:new Set(payload.favorites.map(i=>i.id)),mapIds:payload.maps.map(m=>m.id),availablePlaces:new Set(payload.references.map(r=>r.key))};
}
export function planSettings(kind,s,ctx){
  if(!object(s))throw Error('This plan has invalid settings.');
  if(kind==='inventory'){
    if(!ctx.containerIds.includes(s.container))throw Error('This saved container is unavailable.');
    return {container:s.container};
  }
  if(kind==='weapons'){
    if(!Number.isFinite(s.distance)||s.distance<0||s.distance>150||!['head','body'].includes(s.aim)||!ctx.armorIds.includes(s.armor)||!['combat','stats'].includes(s.mode))throw Error('This combat situation is invalid.');
    return {distance:s.distance,aim:s.aim,armor:s.armor,mode:s.mode};
  }
  if(!Number.isInteger(s.level)||s.level<1||s.level>5)throw Error('This Notoriety level is invalid.');
  return {level:s.level};
}
export function cleanPlanRows(raw,kind,ctx){
  if(!Array.isArray(raw)||raw.length>12)throw Error('Each tool supports up to 12 saved plans.');
  const seen=new Set();
  return raw.map(r=>{
    if(!object(r)||!safeId(r.id)||seen.has(r.id)||typeof r.name!=='string'||!r.name.trim()||r.name.length>60||!Number.isSafeInteger(r.updated)||r.updated<0||r.updated>4102444800000)throw Error('A saved plan has an invalid name, ID or date.');
    seen.add(r.id);
    const byId=kind==='weapons'?ctx.weapons:ctx.items;
    if(kind==='inventory'&&r.plan?.placements!==undefined&&(!Array.isArray(r.plan.placements)||r.plan.placements.length>180||r.plan.placements.some(p=>!p||!byId.has(p.id)||!Number.isSafeInteger(p.qty)||p.qty<1||p.qty>1000000||!Number.isInteger(p.x)||!Number.isInteger(p.y)||p.x<0||p.y<0)))throw Error('A saved bag placement is invalid.');
    return {id:r.id,name:r.name.trim(),updated:r.updated,plan:cleanWorkspace(r.plan,kind,byId,s=>planSettings(kind,s,ctx))};
  });
}
export function cleanModule(name,raw,ctx){
  if(planKinds.includes(name))return cleanPlanRows(raw,name,ctx);
  switch(name){
    case 'favorites':return cleanFavoriteIds(raw);
    case 'favoriteDates':{
      if(!object(raw)||Object.keys(raw).length>2000||Object.entries(raw).some(([id,value])=>!id||id.length>160||typeof value!=='string'||!Number.isFinite(Date.parse(value))))throw Error('Favorite save dates could not be read.');
      return normalizeFavoriteDates(Object.entries(raw));
    }
    case 'cycles':return validateCycles(raw);
    case 'servers':{
      if(!Array.isArray(raw)||raw.length>60)throw Error('Choose up to 60 saved servers.');
      const result=cleanTimers(raw);
      if(result.length!==raw.length||new Set(result.map(s=>s.id)).size!==result.length)throw Error('A saved server record is invalid.');
      return result;
    }
    case 'mainState':if(raw!==''&&!safeId(raw))throw Error('The selected server could not be read.');return raw;
    case 'notes':return mapNotesExport(validateMapNotes(raw,ctx.mapIds));
    case 'places':return progressExport(validateMapProgress(raw,ctx.availablePlaces));
    case 'preparations':return cleanLocationPreparations(raw,ctx.items);
    case 'history':return cleanHistory(raw);
    case 'recentTools':if(!Array.isArray(raw)||raw.length>5||raw.some(k=>![...planKinds,'timer'].includes(k)))throw Error('Recent tools could not be read.');return [...new Set(raw)];
    case 'daily':return cleanDailyRecord(raw);
    default:throw Error('Unsupported backup section.');
  }
}
/** Each section is normalized by its own schema in cleanModule.
 * @returns {{data: Record<string, any>, errors: Record<string, string>, present: string[]}}
 */
export function readDashboard(storage,ctx){
  const data={},errors={},present=[];
  for(const [name,info] of Object.entries(moduleInfo))try{
    const text=storage.getItem(info.key);
    if(text!==null)present.push(name);
    data[name]=cleanModule(name,text===null?info.empty:info.raw?text:JSON.parse(text),ctx);
  }catch{data[name]=null;errors[name]=`${info.label} could not be read. The stored record has not been changed.`;}
  return {data,errors,present};
}
export function parseDashboardBackup(text,ctx){
  if(typeof text!=='string'||new TextEncoder().encode(text).length>backupLimit)throw Error('Choose a backup smaller than 2 MB.');
  let raw;try{raw=JSON.parse(text);}catch{throw Error('This backup is not valid JSON.');}
  if(!object(raw)||raw.kind!=='robrun-companion-backup'||raw.version!==1||!object(raw.data))throw Error('Choose a ROB RUN Companion dashboard backup (version 1).');
  const names=Object.keys(raw.data);
  if(!names.length||names.some(n=>!Object.hasOwn(moduleInfo,n)))throw Error('This backup contains unsupported sections.');
  return Object.fromEntries(names.map(n=>[n,cleanModule(n,raw.data[n],ctx)]));
}
export function exportDashboard(snapshot){
  if(Object.keys(snapshot.errors).length)throw Error('Some records could not be read. Download stored records for recovery before clearing or restoring data.');
  const text=JSON.stringify({kind:'robrun-companion-backup',version:1,exportedAt:new Date().toISOString(),data:snapshot.data});
  if(new TextEncoder().encode(text).length>backupLimit)throw Error('This combined backup is larger than 2 MB. Export map notes and saved places separately from the map before reducing those records here.');
  return text;
}
export function moduleCount(name,value){
  if(value===null||value===undefined)return 0;
  if(name==='notes')return value.notes.length;
  if(name==='places')return value.entries.length;
  if(name==='daily')return (value.legacy?.total??value.total??0)+(value.days||[]).filter(d=>d.date!==value.legacy?.done&&(d.loot?.guesses.length||d.quiz?.answers.length)).length;
  if(name==='favoriteDates')return Object.keys(value).length;
  return Array.isArray(value)?value.length:value?1:0;
}
export function mergeDashboard(current,incoming,ctx){
  const merged={},counts=[];
  for(const [name,value] of Object.entries(incoming)){
    if(current.errors[name])throw Error(`Cannot merge ${moduleInfo[name].label.toLowerCase()} while the existing record is unreadable. Export a recovery file and resolve that section first.`);
    const existing=current.data[name];let result;
    if(name==='favorites')result=cleanFavoriteIds([...existing,...value]);
    else if(name==='favoriteDates')result={...value,...existing};
    else if(planKinds.includes(name)||name==='servers'){
      const ids=new Set(existing.map(r=>r.id)),names=new Set(existing.map(r=>r.name.toLowerCase()));
      const additions=value.filter(r=>!ids.has(r.id)).map(row=>{
        if(name==='servers')return row;
        let label=row.name,index=1;
        while(names.has(label.toLowerCase())){const suffix=index===1?' (imported)':` (imported ${index})`;label=row.name.slice(0,60-suffix.length)+suffix;index++;}
        names.add(label.toLowerCase());return {...row,name:label};
      });
      result=[...existing,...additions];
    }else if(name==='notes')result=mapNotesExport(mergeMapNotes(existing.notes,value.notes));
    else if(name==='preparations'||name==='cycles')result=[...existing,...value.filter(row=>!existing.some(r=>r.id===row.id))];
    else if(name==='places')result=progressExport(mergeMapProgress(existing.entries,value.entries));
    else if(name==='history'){
      const records=[...existing,...value].sort((a,b)=>b.at-a.at),seen=new Set();
      result=records.filter(r=>{const k=r.kind+':'+r.id;if(seen.has(k))return false;seen.add(k);return true;}).slice(0,HISTORY_LIMIT);
    }else if(name==='recentTools')result=[...new Set([...existing,...value])].slice(0,5);
    else if(name==='daily')result=mergeDailyRecords(existing,value);
    else if(name==='mainState')result=existing||value;
    merged[name]=cleanModule(name,result,ctx);
    counts.push({name,label:moduleInfo[name].label,before:moduleCount(name,existing),after:moduleCount(name,result),incoming:moduleCount(name,value)});
  }
  // A preferred timer must refer to an actual restored timer, never to another site's data.
  if(merged.mainState&&!(merged.servers||current.data.servers||[]).some(s=>s.id===merged.mainState))merged.mainState='';
  return {data:merged,counts};
}
export function writeDashboard(storage,updates,ctx){
  const prepared=Object.entries(updates).map(([name,value])=>{
    if(!Object.hasOwn(moduleInfo,name))throw Error('Unsupported storage section.');
    const clean=cleanModule(name,value,ctx),info=moduleInfo[name];
    return {key:info.key,value:info.raw?clean:JSON.stringify(clean)};
  });
  const before=prepared.map(r=>({...r,previous:storage.getItem(r.key)}));
  try{for(const row of prepared)storage.setItem(row.key,row.value);}
  catch{
    let rollbackFailed=false;
    for(const row of before)try{if(row.previous===null)storage.removeItem(row.key);else storage.setItem(row.key,row.previous);}catch{rollbackFailed=true;}
    throw Error(rollbackFailed?'Storage failed and some records could not be restored. Keep this page open and download stored records for recovery.':'Browser storage failed. The previous records were restored; no import was applied.');
  }
}
export function savedPlans(snapshot){return planKinds.flatMap(kind=>(snapshot.data[kind]||[]).map(row=>({...row,kind}))).sort((a,b)=>b.updated-a.updated);}
export function dashboardSetup(snapshot){
  const {data,errors}=snapshot;
  const hasPlans=savedPlans(snapshot).length>0;
  const hasGear=(data.favorites?.length||0)>0;
  const hasMap=(data.notes?.notes.length||0)>0||(data.places?.entries||[]).some(p=>p.favorite||p.explored);
  // Passive history/daily records and cleared map flags are not completed setup.
  // An unreadable section is reported as an error, never presented as empty.
  const missing={
    plans:!hasPlans&&!planKinds.some(kind=>errors[kind]),
    gear:!hasGear&&!errors.favorites,
    maps:!hasMap&&!errors.notes&&!errors.places,
  };
  const hasStoredData=Object.entries(data).some(([name,value])=>!['favoriteDates','mainState','recentTools'].includes(name)&&moduleCount(name,value)>0);
  return {missing,showGuidance:Object.values(missing).some(Boolean),hasStoredData};
}
export function planReference(plan,items){
  let total=0,unknown=0;
  for(const row of plan.entries){const item=items.get(row.id);if(item?.sellBase==null)unknown+=row.qty;else total+=item.sellBase*row.qty;}
  return {total,unknown,pieces:plan.entries.reduce((sum,row)=>sum+row.qty,0)};
}
export function activeDailyStreak(record,today=new Date().toISOString().slice(0,10)){
  const yesterday=new Date(Date.parse(today)-86400000).toISOString().slice(0,10);
  return record&&(record.last===today||record.last===yesterday)?record.streak:0;
}
export function updateDashboardFavorites(snapshot,baseline,selected,ctx,now=Date.now()){
  if(snapshot.errors.favorites||snapshot.errors.favoriteDates)throw Error('The saved favorites record needs attention before it can be edited.');
  if(!Array.isArray(baseline)||!Array.isArray(selected)||selected.some(id=>!ctx.knownFavorites.has(id)))throw Error('Choose items from the current catalog.');
  const before=new Set(baseline.filter(id=>ctx.knownFavorites.has(id))),choice=new Set(selected);
  const removed=new Set([...before].filter(id=>!choice.has(id))),added=[...choice].filter(id=>!before.has(id));
  const favorites=cleanFavoriteIds([...snapshot.data.favorites.filter(id=>!removed.has(id)),...added]);
  const favoriteDates={...snapshot.data.favoriteDates};
  for(const id of removed)delete favoriteDates[id];
  for(const id of added)if(!favoriteDates[id])favoriteDates[id]=new Date(now).toISOString();
  return {favorites,favoriteDates};
}
export function upsertDashboardNote(snapshot,input,ctx,now=Date.now()){
  if(snapshot.errors.notes)throw Error('Saved map notes could not be read. They have not been changed.');
  const notes=snapshot.data.notes.notes,previous=notes.find(n=>n.id===input.id);
  if(input.editing&&!previous)throw Error('This note was removed in another tab.');
  const map=ctx.maps.find(m=>m.id===input.mapId);if(!map)throw Error('Choose an available map.');
  const row={id:input.id,mapId:input.mapId,title:input.title,text:input.text,u:input.u,v:input.v,archived:previous?.archived||false,mapVersion:map.version,updatedAt:new Date(now).toISOString()};
  return {notes:cleanModule('notes',mapNotesExport([...notes.filter(n=>n.id!==row.id),row]),ctx)};
}
export function upsertDashboardTimer(snapshot,input,ctx,now=Date.now()){
  if(snapshot.errors.servers)throw Error('Saved timers could not be read. They have not been changed.');
  const rows=snapshot.data.servers,previous=rows.find(s=>s.id===input.id);
  if(input.editing&&!previous)throw Error('This timer was removed in another tab.');
  if(!['eu','us'].includes(input.region))throw Error('Choose a server region.');
  const serverId=input.serverId?stateId(input.serverId,input.region):null;
  if(input.serverId&&!serverId)throw Error('Enter a valid State ID, or leave it blank.');
  const name=String(input.name||'').trim()||serverId;
  if(!name||name.length>80)throw Error('Enter a name from 1 to 80 characters.');
  if(input.mode!=='lifetime'&&input.mode!=='opening')throw Error('Choose opening time or Lifetime.');
  const values=input.mode==='lifetime'?timerFromLifetime(input.days,input.hours,input.minutes,now):timerFromOpening(input.startAt,{source:'manual-opening',checkedAt:now});
  if(previous&&previous.periodDays!==7&&input.mode==='opening'){values.periodDays=previous.periodDays;values.wipeAt=values.startAt+previous.periodDays*DAY;}
  const region=serverId?.startsWith('US-')?'us':serverId?.startsWith('EU-')?'eu':input.region;
  const row={...values,version:2,id:input.id,name,serverId,region};
  return {servers:cleanModule('servers',[...rows.filter(s=>s.id!==row.id),row],ctx),mainState:row.id};
}
export function dashboardWorkspaceBridge(storage,ctx,onUpdate=null){
  const byKey=new Map(Object.entries(moduleInfo).map(([name,info])=>[info.key,name]));
  const legacy=new Set(['rr_tool_plan_v1_loot','rr_tool_plan_v1_sale','rr_tool_plan_v1_weapons']);
  const apply=updates=>onUpdate?onUpdate(updates):writeDashboard(storage,updates,ctx);
  return {
    getItem(key){if(!byKey.has(key)&&!legacy.has(key))throw Error('This saved record is not part of the Dashboard.');return storage.getItem(key);},
    setItem(key,value){const name=byKey.get(key);if(!name)throw Error('This saved record cannot be changed here.');const current=readDashboard(storage,ctx);if(current.errors[name])throw Error('This stored record is unreadable. It has not been overwritten.');const info=moduleInfo[name];apply({[name]:cleanModule(name,info.raw?value:JSON.parse(value),ctx)});},
    removeItem(key){const name=byKey.get(key);if(!name)throw Error('This saved record cannot be removed here.');apply({[name]:moduleInfo[name].empty});},
  };
}
