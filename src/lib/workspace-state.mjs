import {normalizeEntries} from './tool-engine.mjs';
export const workspacePaths={loot:'/tools/loot-calculator/',sale:'/tools/sale-calculator/',weapons:'/tools/weapon-compare/',inventory:'/tools/inventory/'};
export function cleanWorkspace(raw,kind,byId,settingsValidator){
 if(!raw||raw.version!==2||raw.kind!==kind)throw new Error('This plan belongs to a different tool.');
 const entries=normalizeEntries(raw.entries,byId);
 if(kind==='weapons'&&(entries.length<2||entries.length>4||entries.some(x=>x.qty!==1)))throw new Error('Compare two to four different weapons.');
 const settings=settingsValidator(raw.settings||{});
 const placements=kind==='inventory'&&Array.isArray(raw.placements)?raw.placements.slice(0,180).filter(p=>p&&byId.has(p.id)&&Number.isSafeInteger(p.qty)&&p.qty>0&&Number.isInteger(p.x)&&Number.isInteger(p.y)&&p.x>=0&&p.y>=0).map((p,i)=>({uid:'p'+i,id:p.id,qty:p.qty,x:p.x,y:p.y})):[];
 return {version:2,kind,entries,settings,...(kind==='inventory'?{placements}:{} )};
}
export function decodeWorkspace(text,kind,byId,validator){if(typeof text!=='string'||text.length>24000)throw new Error('This shared plan is too large.');try{return cleanWorkspace(JSON.parse(text),kind,byId,validator);}catch(e){throw new Error(e instanceof SyntaxError?'The shared plan could not be read.':e.message);}}
export const workspaceUrl=plan=>workspacePaths[plan.kind]+'?plan2='+encodeURIComponent(JSON.stringify(plan));
export const listUrl=(path,entries)=>path+(entries.length?'?list='+encodeURIComponent(JSON.stringify(entries)):'');
