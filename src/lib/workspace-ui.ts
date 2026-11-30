import {decodeWorkspace,cleanWorkspace,workspaceUrl,listUrl} from './workspace-state.mjs';
import {normalizeEntries} from './tool-engine.mjs';
import {workspaceStorage,embeddedDashboard} from './dashboard-workspace.mjs';
export {listUrl};
export function syncToolLinks(entries:{id:string;qty:number}[],byId:Map<string,any>){
 const paths:Record<string,string>={loot:'/tools/loot-calculator/',sale:'/tools/sale-calculator/',inventory:'/tools/inventory/',weapons:'/tools/weapon-compare/'};
 document.querySelectorAll<HTMLAnchorElement>('[data-tool-kind]').forEach(a=>{const kind=a.dataset.toolKind!,rows=kind==='weapons'?entries.filter(r=>byId.get(r.id)?.weaponId||byId.get(r.id)?.damagePoints).slice(0,4).map(r=>({id:r.id,qty:1})):entries;a.href=listUrl(paths[kind],rows);});
}
export function initialEntries(byId:Map<string,any>,aliases:Map<string,string>){
 const q=new URLSearchParams(location.search);let rows:any[]=[];
 const list=q.get('list'),legacy=q.get('plan');
 if(list){if(list.length>16000)throw new Error('This item list is too large.');rows=JSON.parse(list);}
 else if(legacy){const p=JSON.parse(legacy);if(p.version!==1||!Array.isArray(p.entries))throw new Error('The older plan could not be read.');rows=p.entries;}
 else rows=[...new Set(q.getAll('add'))].map(id=>({id,qty:q.getAll('add').length===1?Number(q.get('qty')||1):1}));
 return normalizeEntries(rows.map(r=>({...r,id:aliases.get(r.id)||r.id})),byId);
}
export function setupPlans(kind:string,byId:Map<string,any>,get:()=>any,apply:(p:any)=>void,validateSettings:(s:any)=>any,summary:()=>string,aliases:Map<string,string>=new Map()){
 const planStorage=workspaceStorage();
 const root=document.querySelector<HTMLElement>('[data-workspace-plans]')!,message=root.querySelector<HTMLElement>('[data-plan-message]')!,name=root.querySelector<HTMLInputElement>('[data-plan-name]')!,select=root.querySelector<HTMLSelectElement>('[data-saved]')!,output=root.querySelector<HTMLTextAreaElement>('[data-copy-output]')!;
 const key='rr_tools_v2_'+kind;
 let editorBaseline='';const captureBaseline=()=>{editorBaseline=JSON.stringify([get(),name.value]);};
 const tell=(s:string)=>message.textContent=s;
 const read=()=>{const raw=JSON.parse(planStorage.getItem(key)||'[]');if(!Array.isArray(raw))throw new Error('Saved plans could not be read.');return raw.filter(p=>p&&typeof p.name==='string'&&typeof p.id==='string').slice(0,12);};
 const refresh=()=>{select.replaceChildren(new Option('Choose a saved plan…',''));try{for(const p of read())select.add(new Option(p.name,p.id));}catch{tell('Browser storage is unavailable. Sharing still works.');}};
 const guarded=(fn:()=>void)=>()=>{try{fn();}catch(e){tell(e instanceof Error?e.message:'Could not use this plan.');}};
 root.querySelector('[data-save]')!.addEventListener('click',guarded(()=>{const label=name.value.trim()||'My next run',plan=cleanWorkspace(get(),kind,byId,validateSettings),saved=read(),existing=saved.find(p=>p.name.toLowerCase()===label.toLowerCase());if(!existing&&saved.length>=12)throw new Error('You have 12 saved plans. Choose one to update or delete.');const id=existing?.id||Date.now().toString(36);const row={id,name:label,updated:Date.now(),plan};planStorage.setItem(key,JSON.stringify([...saved.filter(p=>p.id!==id),row]));refresh();select.value=id;name.value=label;captureBaseline();tell('Plan saved in this browser.');}));
 root.querySelector('[data-restore]')!.addEventListener('click',guarded(()=>{const p=read().find(p=>p.id===select.value);if(!p)throw new Error('Choose a saved plan first.');apply(cleanWorkspace(p.plan,kind,byId,validateSettings));name.value=p.name;captureBaseline();tell('Saved plan restored.');}));
 root.querySelector('[data-delete]')!.addEventListener('click',guarded(()=>{if(!select.value)throw new Error('Choose a saved plan first.');planStorage.setItem(key,JSON.stringify(read().filter(p=>p.id!==select.value)));refresh();tell('Saved copy deleted. Your current selection is unchanged.');}));
 const copy=async(text:string)=>{try{await navigator.clipboard.writeText(text);output.hidden=true;tell('Copied.');}catch{output.hidden=false;output.value=text;output.focus();output.select();tell('Select and copy the text below.');}};
 root.querySelector('[data-share]')!.addEventListener('click',guarded(()=>{void copy(new URL(workspaceUrl(cleanWorkspace(get(),kind,byId,validateSettings)),location.origin).href);}));
 root.querySelector('[data-summary]')!.addEventListener('click',guarded(()=>{cleanWorkspace(get(),kind,byId,validateSettings);void copy(summary());}));
 // Keep earlier local selections accessible without treating old manual percentages as game rules.
 try{if(!planStorage.getItem(key)){const legacy=JSON.parse(planStorage.getItem('rr_tool_plan_v1_'+kind)||'null');if(legacy?.version===1&&legacy.kind===kind&&Array.isArray(legacy.entries)){const plan=cleanWorkspace({...get(),entries:legacy.entries.map((r:any)=>({id:aliases.get(r.id)||r.id,qty:r.qty}))},kind,byId,validateSettings);planStorage.setItem(key,JSON.stringify([{id:'legacy',name:'Earlier saved selection',updated:Date.now(),plan}]));tell('Earlier saved items are available in Restore. Recheck the current game settings.');}}}catch{/* The original saved data remains untouched if it cannot be migrated. */}
 refresh();const shared=new URLSearchParams(location.search).get('plan2');if(shared!==null)try{apply(decodeWorkspace(shared,kind,byId,validateSettings));tell('Shared plan loaded. Save a copy to keep it in this browser.');}catch(e){tell((e as Error).message+' Your saved plans were not changed.');}
 try{const recent=JSON.parse(planStorage.getItem('rr_tools_recent_v1')||'[]');planStorage.setItem('rr_tools_recent_v1',JSON.stringify([kind,...(Array.isArray(recent)?recent:[]).filter(k=>k!==kind&&['loot','sale','inventory','weapons','timer'].includes(k))].slice(0,5)));}catch{}
 try{const wanted=new URLSearchParams(location.search).get('saved'),owned=wanted?read().find(p=>p.id===wanted):null;if(owned){name.value=owned.name;select.value=owned.id;tell('Editing '+owned.name+'. Save to update this named plan.');}}catch{tell('The saved plan name could not be read. Your saved records were not changed.');}
 if(embeddedDashboard()){captureBaseline();(window as any).__rrDashboardUnsaved=()=>JSON.stringify([get(),name.value])!==editorBaseline;}
 return {tell};
}
export const money=(n:number|null)=>n===null?'No price':new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0}).format(n);
export function node<K extends keyof HTMLElementTagNameMap>(tag:K,className='',text?:string){const el=document.createElement(tag);el.className=className;if(text!==undefined)el.textContent=text;return el;}
export function itemImage(item:any,className=''){if(!item.art)return null;const img=node('img',className);img.src=item.art;img.alt='';img.loading='lazy';img.width=128;img.height=128;return img;}
