import {LOCATION_PREPARATION_KEY,cleanLocationPreparation,cleanLocationPreparations,locationTotals,upsertLocationToolPlan,writeLocationUpdates} from './location-plan.mjs';
import {listUrl} from './workspace-state.mjs';
import {workspaceStorage,embeddedDashboard} from './dashboard-workspace.mjs';
import {MAP_PROGRESS_KEY,validateMapProgress,progressExport,progressKey} from './map-progress.mjs';

const root=document.querySelector<HTMLElement>('[data-location-profile]')!;
const payload=JSON.parse(document.getElementById('location-profile-data')!.textContent!);
const byId=new Map<string,any>(payload.items.map((i:any)=>[i.id,i]));
const storage=workspaceStorage();
const q=<T extends HTMLElement=HTMLElement>(selector:string)=>root.querySelector<T>(selector)!;
const status=q('[data-profile-status]');
const money=(n:number)=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0}).format(n);
let state:any={id:payload.slug,entries:[],kit:[],updated:Date.now()};
let savedState='';
const signature=()=>JSON.stringify([state.entries,state.kit]);
const tell=(text:string,error=false)=>{status.textContent=text;status.dataset.error=String(error);
 const notice=root.querySelector('[data-kit-notice]');
 if(notice)notice.textContent=text;};
const guard=(action:()=>void)=>{try{action();}catch(e){tell(e instanceof Error?e.message:'This action could not be completed.',true);}};
const current=()=>cleanLocationPreparation({...state,updated:Date.now()},byId);
const allSaved=()=>cleanLocationPreparations(JSON.parse(storage.getItem(LOCATION_PREPARATION_KEY)||'[]'),byId);
const safeLink=(anchor:HTMLAnchorElement,path:string,entries:any[])=>{
 anchor.href=listUrl(path,entries.map(({id,qty})=>({id,qty})));
 anchor.setAttribute('aria-disabled',String(!entries.length));
};
function render(){
 const totals=locationTotals(state,byId,payload.levels);
 q('[data-loot-total]').textContent=money(totals.base);
 q('[data-selected-types]').textContent=String(state.entries.length);
 q('[data-loot-space]').textContent=String(totals.cells);
 const cargo=state.entries.filter((r:any)=>byId.get(r.id).channel==='cargo').reduce((n:number,r:any)=>n+r.qty,0);
 q('[data-loot-cargo]').textContent=String(cargo);
 q('[data-unknown-value]').hidden=!totals.unknown;
 q('[data-unknown-value]').textContent=totals.unknown?`${totals.unknown} selected units have no price and are excluded from the total.`:'';
 for(const row of root.querySelectorAll<HTMLElement>('[data-loot-row]')){
  const entry=state.entries.find((r:any)=>r.id===row.dataset.lootRow);
  row.classList.toggle('is-selected',Boolean(entry));
  const input=row.querySelector<HTMLInputElement>('input')!;
  if(document.activeElement!==input)input.value=String(entry?.qty||0);
 }
 for(const button of root.querySelectorAll<HTMLButtonElement>('[data-kit-toggle]')){
  const picked=state.kit.some((r:any)=>r.id===button.dataset.kitToggle);
  button.setAttribute('aria-pressed',String(picked));
  button.setAttribute('aria-label',`${picked?'Remove':'Add'} ${payload.kit.find((t:any)=>t.id===button.dataset.kitToggle).label} ${picked?'from':'to'} kit`);
  if(button.dataset.addLabel && button.dataset.addedLabel){
   button.textContent=picked?button.dataset.addedLabel:button.dataset.addLabel;
  }else if(button.hasAttribute('data-compact-toggle')){
   button.textContent=picked?'✓ Added ×'+button.dataset.qty:'Add ×'+button.dataset.qty;
  }else{
   button.textContent=picked?'Remove from kit':`Add ×${button.dataset.qty} to kit`;
  }
 }
 for(const link of root.querySelectorAll<HTMLAnchorElement>('[data-pick-tool]')){
  const picked=state.kit.some((r:any)=>r.id===link.dataset.pickTool);
  link.textContent=picked?'View selected tool ↓':link.dataset.pickLabel!;
 }
 const kitList=q('[data-kit-list]');kitList.replaceChildren();
 if(!state.kit.length){const p=document.createElement('p');p.className='profile-muted';p.textContent='Choose the access tools for your visit below. Add only the areas you intend to open.';kitList.append(p);}
 for(const entry of state.kit){
  const tool=payload.kit.find((r:any)=>r.id===entry.id),label=document.createElement('label');label.className='profile-kit-check';
  const check=document.createElement('input');check.type='checkbox';check.checked=entry.ready;check.setAttribute('aria-label',`Prepared ${tool.label}`);
  check.addEventListener('change',()=>{entry.ready=check.checked;renderReady();markDirty();});
  const span=document.createElement('span');span.textContent=`${entry.qty} × ${tool.label}`;
  const small=document.createElement('small');small.textContent='Prepared';label.append(check,span,small);kitList.append(label);
 }
 renderReady();
 for(const link of root.querySelectorAll<HTMLAnchorElement>('[data-profile-tool]')){
  const kind=link.dataset.profileTool!;
  safeLink(link,kind==='kit'?'/tools/inventory/':kind==='inventory'?'/tools/inventory/':kind==='sale'?'/tools/sale-calculator/':'/tools/loot-calculator/',kind==='kit'?state.kit:state.entries);
 }
 for(const save of root.querySelectorAll<HTMLButtonElement>('[data-save-preparation]'))save.disabled=!state.entries.length&&!state.kit.length;
 const summary=root.querySelector('[data-kit-summary]');
 if(summary)summary.textContent=state.kit.map((entry:any)=>payload.kit.find((tool:any)=>tool.id===entry.id).label+' ×'+entry.qty).join(' · ')||summary.getAttribute('data-empty-label')||'Choose tools above.';
 const selectionActions=root.querySelector<HTMLElement>('[data-selection-actions]');
 if(selectionActions)selectionActions.hidden=!state.entries.length&&!state.kit.length&&!savedState;
 q('[data-profile-dirty]').textContent=savedState&&signature()===savedState?'Saved on this device':state.entries.length||state.kit.length?'Unsaved changes':'No plan selected yet';
}
function renderReady(){q('[data-prepared-count]').textContent=`${state.kit.filter((r:any)=>r.ready).length} of ${state.kit.length} tools prepared`;}
function markDirty(){q('[data-profile-dirty]').textContent=signature()===savedState?'Saved on this device':'Unsaved changes';}
root.querySelectorAll<HTMLElement>('[data-profile-js]').forEach(el=>el.hidden=false);
for(const row of root.querySelectorAll<HTMLElement>('[data-loot-row]')){
 const input=row.querySelector<HTMLInputElement>('input')!,id=row.dataset.lootRow!;
 input.addEventListener('input',()=>{
  const n=input.valueAsNumber;
  if(!Number.isSafeInteger(n)||n<0||n>1000000){input.setAttribute('aria-invalid','true');tell('Enter a whole quantity from 0 to 1,000,000. The last valid selection is kept.',true);return;}
  input.removeAttribute('aria-invalid');state.entries=state.entries.filter((r:any)=>r.id!==id);if(n)state.entries.push({id,qty:n});tell('');render();
 });
 input.addEventListener('change',()=>{if(input.hasAttribute('aria-invalid')){input.value=String(state.entries.find((r:any)=>r.id===id)?.qty||0);input.removeAttribute('aria-invalid');}});
 row.querySelector('[data-add-loot]')?.addEventListener('click',()=>{input.value=String(Math.min(1000000,(state.entries.find((r:any)=>r.id===id)?.qty||0)+1));input.dispatchEvent(new Event('input'));});
}
for(const button of root.querySelectorAll<HTMLButtonElement>('[data-kit-toggle]'))button.addEventListener('click',()=>{
 const id=button.dataset.kitToggle!,entry=state.kit.find((r:any)=>r.id===id);
 state.kit=entry?state.kit.filter((r:any)=>r.id!==id):[...state.kit,{id,qty:Number(button.dataset.qty),ready:false}];tell('');render();
});
for(const link of root.querySelectorAll<HTMLAnchorElement>('[data-pick-tool]'))link.addEventListener('click',event=>{
 if(event.ctrlKey||event.shiftKey||event.altKey||event.metaKey)return;
 const button=q<HTMLButtonElement>(`[data-kit-toggle="${link.dataset.pickTool}"]`);
 if(button.getAttribute('aria-pressed')!=='true')button.click();
 button.focus({preventScroll:true});
});
for(const link of root.querySelectorAll<HTMLAnchorElement>('[data-profile-tool]'))link.addEventListener('click',event=>{
 if(link.getAttribute('aria-disabled')==='true'){event.preventDefault();tell(link.dataset.profileTool==='kit'?'Add a tool to your kit first.':'Choose at least one loot quantity first.',true);status.focus();}
});
for(const save of root.querySelectorAll('[data-save-preparation]'))save.addEventListener('click',()=>guard(()=>{
 const preparation=current(),rows=allSaved();
 if(!preparation.entries.length&&!preparation.kit.length)throw Error('Choose loot or tools before saving.');
 const updates:Record<string,any>={[LOCATION_PREPARATION_KEY]:[...rows.filter((r:any)=>r.id!==payload.slug),preparation]};
 for(const kind of ['loot','inventory']){
  const entries=kind==='loot'?preparation.entries:preparation.kit;
  const key='rr_tools_v2_'+kind;
  const existing=storage.getItem(key);
  if(!entries.length&&existing===null)continue;
  updates[key]=upsertLocationToolPlan(JSON.parse(existing||'[]'),preparation,kind,payload.name);
 }
 writeLocationUpdates(storage,updates);state=preparation;savedState=signature();render();tell('Preparation saved on this device. Continue your saved plans in Dashboard.');
}));
q('[data-restore-preparation]').addEventListener('click',()=>guard(()=>{
 const saved=allSaved().find((r:any)=>r.id===payload.slug);
 if(!saved)throw Error('No saved preparation for this location yet.');
 state=saved;savedState=signature();render();tell('Saved preparation restored.');
}));
q('[data-clear-selection]').addEventListener('click',()=>{state={id:payload.slug,entries:[],kit:[],updated:Date.now()};render();tell('Current selection cleared. Saved copies were kept.');});
const filter=root.querySelector<HTMLSelectElement>('[data-loot-filter]');
const areaButtons=root.querySelectorAll<HTMLButtonElement>('[data-filter-area]');
function filterLoot(area:string){
 let count=0;
 for(const row of root.querySelectorAll<HTMLElement>('[data-loot-row]')){
  row.hidden=Boolean(area&&row.dataset.group!==area);
  if(!row.hidden)count++;
 }
 for(const button of areaButtons)button.setAttribute('aria-pressed',String(button.dataset.filterArea===area));
 q('[data-loot-count]').textContent=`${count} item references shown`;
}
filter?.addEventListener('change',()=>filterLoot(filter.value));
for(const button of areaButtons)button.addEventListener('click',()=>filterLoot(button.dataset.filterArea!));
const copy=q('[data-copy-preparation]'),fallback=q<HTMLTextAreaElement>('[data-copy-fallback]');
copy.addEventListener('click',()=>{const lines=[payload.name,'KIT',...state.kit.map((r:any)=>`${r.ready?'[x]':'[ ]'} ${r.qty} × ${payload.kit.find((k:any)=>k.id===r.id).label}`),'PLANNED LOOT',...state.entries.map((r:any)=>`${r.qty} × ${byId.get(r.id).name}`),'Base loot value: '+money(locationTotals(state,byId,payload.levels).base),location.origin+'/locations/'+payload.slug+'/'];const text=lines.join('\n');const showFallback=()=>{fallback.hidden=false;fallback.value=text;fallback.focus();fallback.select();tell('Copy the selected preparation text below.');};if(!navigator.clipboard){showFallback();return;}void navigator.clipboard.writeText(text).then(()=>tell('Preparation copied.')).catch(showFallback);});

const available=new Set<string>(payload.progressKeys);
function progress(){return validateMapProgress(JSON.parse(storage.getItem(MAP_PROGRESS_KEY)||JSON.stringify(progressExport([]))),available);}
function renderProgress(){guard(()=>{
 const entries=progress(),entry=entries.find((e:any)=>e.mapId===payload.mapId&&e.kind==='place'&&e.id===payload.placeId);
 for(const field of ['favorite','explored']){const input=q<HTMLInputElement>(`[data-place-${field}]`);input.checked=Boolean(entry?.[field]);}
});}
for(const field of ['favorite','explored'])q<HTMLInputElement>(`[data-place-${field}]`).addEventListener('change',event=>guard(()=>{
 const input=event.currentTarget as HTMLInputElement;
 try{const entries=progress(),entry=entries.find((e:any)=>e.mapId===payload.mapId&&e.kind==='place'&&e.id===payload.placeId)||{mapId:payload.mapId,kind:'place',id:payload.placeId,favorite:false,explored:false,mapVersion:payload.mapVersion};
 const next={...entry,[field]:input.checked};storage.setItem(MAP_PROGRESS_KEY,JSON.stringify(progressExport([...entries.filter((r:any)=>progressKey(r)!==progressKey(next)),next])));tell('Location status saved and shared with the map.');}
 catch(e){input.checked=!input.checked;throw e;}
}));
try{const saved=allSaved().find((r:any)=>r.id===payload.slug);if(saved){state=saved;savedState=signature();tell('Your saved preparation has been restored.');}}catch{tell('Saved preparations could not be read. They were kept unchanged; you can still use the tools without saving.',true);}
render();renderProgress();
// Keep the phone shortcut away from the very controls it is meant to reveal.
const mobileShortcut=q<HTMLAnchorElement>('.profile-mobile-kit');
if(mobileShortcut)new IntersectionObserver(entries=>{mobileShortcut.classList.toggle('is-at-kit',entries.some(e=>e.isIntersecting));},{threshold:0}).observe(q('.profile-plan-rail'));
window.addEventListener('storage',event=>{if(event.key===MAP_PROGRESS_KEY)renderProgress();});
if(embeddedDashboard())(window as any).__rrDashboardUnsaved=()=>signature()!==savedState&&Boolean(state.entries.length||state.kit.length);
