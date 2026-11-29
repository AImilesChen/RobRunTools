import {damageAt} from './tool-engine.mjs';

export const weaponClasses = [
 {id:'rifle',label:'Rifles',description:'Compare range, damage and magazine size.',art:'rc556_m1'},
 {id:'smg',label:'SMGs',description:'Check fire rate alongside damage falloff.',art:'cb45_m1'},
 {id:'shotgun',label:'Shotguns',description:'Read pellet damage and reload limits.',art:'tag12_m1'},
 {id:'pistol',label:'Pistols',description:'Compare sidearms and inventory space.',art:'vulture_m1'},
 {id:'machine-gun',label:'Machine guns',description:'Check magazine capacity and reload time.',art:'m249_m2'},
];
export const weaponPageSize = 12;
export const weaponPageUrl = page => page <= 1 ? '/weapons/' : `/weapons/page/${page}/`;
export function buildWeaponCatalog(weapons,items) {
 const byId=new Map(items.map(i=>[i.id,i]));
 return weapons.map(w=>{
  const item=byId.get(w.id),family=w.name.replace(/\s+Mk\d+$/i,''),mk=Number(w.name.match(/Mk(\d+)$/i)?.[1]||0);
  const classId=w.id==='m249_m2'?'machine-gun':({'Assault rifle':'rifle',SMG:'smg',Shotgun:'shotgun',Handgun:'pistol'}[w.type]);
  if(!classId)throw new Error(`Unmapped weapon class: ${w.id}`);
  const body=damageAt(w,0),head=damageAt(w,0,'head'),shot=body*w.pellets;
  return {...w,family,mk,classId,classLabel:weaponClasses.find(c=>c.id===classId).label,
   body,head,shot,dps:Math.round(shot*1000/w.shotCooldownMs),rpm:Math.round(60000/w.shotCooldownMs),range:w.damagePoints[1][0],
   buyPrice:w.buyPrice??null,sellBase:item?.sellBase??null,width:item?.width??null,height:item?.height??null,
   aliases:[w.id,w.gameId,family.replace(/[^a-z0-9]/gi,''),w.name.replace(/Mk/g,'Mark ')].join(' '),
   url:w.url||`/items/${w.catalogId}/`,art:w.art||null};
 }).sort((a,b)=>a.family.localeCompare(b.family)||a.mk-b.mk);
}
export function filterWeapons(catalog,state,favorites=[]) {
 const tokens=String(state.q||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim().split(/\s+/).filter(Boolean);
 const highest=new Map();
 for(const w of catalog)highest.set(w.family,Math.max(highest.get(w.family)||0,w.mk));
 const max=state.max===''||state.max==null?null:Number(state.max);
 const filtered=catalog.filter(w=>
  (!state.type||state.type==='all'||w.classId===state.type)&&
  (!state.rarity||state.rarity==='all'||w.rarity===state.rarity)&&
  (!state.mk||state.mk==='all'||(state.mk==='latest'?w.mk===highest.get(w.family):w.mk===Number(state.mk)))&&
  (max===null||!Number.isFinite(max)||max<0||(w.buyPrice!==null&&w.buyPrice<=max))&&
  (!state.favorites||favorites.includes(w.catalogId))&&
  tokens.every(t=>(w.name+' '+w.aliases+' '+w.classLabel).toLowerCase().replace(/[^a-z0-9]+/g,' ').includes(t)));
 const sort=state.sort||'name';
 return filtered.sort((a,b)=>{
  if(sort==='name')return (a.family.localeCompare(b.family)||a.mk-b.mk)*(state.dir==='desc'?-1:1);
  const key={damage:'shot',dps:'dps',range:'range',rpm:'rpm',magazine:'magazine',price:'buyPrice','price-desc':'buyPrice'}[sort];
  if(!key)return a.name.localeCompare(b.name);
  if(a[key]===null&&b[key]===null)return a.name.localeCompare(b.name);
  if(a[key]===null)return 1;if(b[key]===null)return -1;
  const direction=state.dir==='asc'?1:state.dir==='desc'?-1:sort==='price'?1:-1;
  return (a[key]-b[key])*direction||a.name.localeCompare(b.name);
 });
}
export function toggleWeaponSelection(ids,id,validIds) {
 if(!validIds.has(id))return {ids,error:'This weapon is unavailable.'};
 if(ids.includes(id))return {ids:ids.filter(x=>x!==id),error:''};
 if(ids.length>=4)return {ids,error:'Your shortlist has four weapons. Remove one before adding another.'};
 return {ids:[...ids,id],error:''};
}
export function weaponPlan(ids) {
 if(ids.length<2||ids.length>4||new Set(ids).size!==ids.length)throw new Error('Choose two to four different weapons.');
 return {version:2,kind:'weapons',entries:ids.map(id=>({id,qty:1})),settings:{distance:30,aim:'body',armor:'none',mode:ids.length===2?'combat':'stats'}};
}
