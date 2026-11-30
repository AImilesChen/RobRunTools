import {readFavorites as readStoredFavorites,readFavoritesMeta as readStoredFavoritesMeta,writeFavorites,FAVORITES_EVENT} from './favorites';
import {cleanFavoriteIds,filterFavorites,parseFavoriteBackup,favoriteBackup,favoriteToolPlan,backupByteLimit} from './favorites-model.mjs';
import {validQty} from './tool-engine.mjs';
import {workspaceStorage} from './dashboard-workspace.mjs';
const root=document.querySelector<HTMLElement>('[data-favorites]');
if(root){
 const designPreview=new URLSearchParams(location.search).get('preview')==='design';
 let exampleIds=['ring_7','action_camera_3_full','gold_bar_1','rc556_m1','cb45_m1'],exampleMeta:Record<string,string>={};
 const readFavorites=()=>designPreview?[...exampleIds]:readStoredFavorites();
 const readFavoritesMeta=()=>designPreview?{...exampleMeta}:readStoredFavoritesMeta();
 const data=JSON.parse(document.getElementById('favorites-data')!.textContent!),records=new Map<string,any>(data.records.map((i:any)=>[i.id,i])),items=new Map<string,any>(data.items.map((i:any)=>[i.id,i])),weapons=new Map<string,any>(data.weapons.map((i:any)=>[i.id,i]));
 const get=<T extends Element=HTMLElement>(selector:string)=>root!.querySelector<T>(selector)!;
 const money=(n:number|null)=>n==null?'Unknown':'$'+n.toLocaleString('en-US',{maximumFractionDigits:2});
 const status=get('[data-favs-status]'),grid=get('[data-favs-grid]'),search=get<HTMLInputElement>('[data-favs-search]'),sort=get<HTMLSelectElement>('[data-favs-sort]');
 const form=get<HTMLFormElement>('[data-favs-filters]'),filterHost=get('.favs-filter-host'),filterDialog=get<HTMLDialogElement>('[data-favs-filter-dialog]'),category=form.elements.namedItem('category') as HTMLSelectElement,rarity=form.elements.namedItem('rarity') as HTMLSelectElement;
 const plan=get('[data-favs-plan]'),planHost=get('[data-favs-plan-host]'),planDialog=get<HTMLDialogElement>('[data-favs-plan-dialog]'),bar=get('[data-favs-bar]'),selected=get('[data-favs-selected]'),level=get<HTMLSelectElement>('[data-favs-level]');
 const confirmDialog=get<HTMLDialogElement>('[data-favs-confirm-dialog]'),toolDialog=get<HTMLDialogElement>('[data-favs-tool-dialog]'),importText=get<HTMLTextAreaElement>('[data-favs-import-text]');
 const importDialog=get<HTMLDialogElement>('[data-favs-import-dialog]'),manageDialog=get<HTMLDialogElement>('[data-favs-manage-dialog]');
 let ids:string[]=[],meta:Record<string,string>={},unreadable=false,entries:{id:string;qty:number}[]=[],shown=24,view='cards',undo:string[]=[],undoMeta:Record<string,string>={},pending:(()=>void)|null=null,returnFocus:HTMLElement|null=null,draft:any=null;
 let planRestored=false,sessionWarning=false;
 let state={q:'',category:'all',rarity:'all',sort:'sale'};
 let statusTimer:ReturnType<typeof setTimeout>;
 function say(text:string){clearTimeout(statusTimer);status.textContent=text;if(importDialog.open)get('[data-favs-import-status]').textContent=text;statusTimer=setTimeout(()=>status.textContent='',6000);}
 function node(tag:string,className='',text=''){const e=document.createElement(tag);e.className=className;e.textContent=text;return e;}
 function button(text:string,action:string,id?:string){const b=node('button','',text) as HTMLButtonElement;b.type='button';b.dataset[action]=id||'1';return b;}
 const displayName=(name:string)=>name.replace(/ · (Common|Uncommon|Epic|Legendary|Exotic)$/,'');
 function reflectQuantityError(){const invalid=[...plan.querySelectorAll<HTMLInputElement>('[data-favs-quantity]')].some(i=>!i.checkValidity()),message=get('[data-favs-quantity-error]');message.hidden=!invalid;message.textContent=invalid?'Enter a whole quantity from 1 to 1,000,000. Totals use the last valid quantities until corrected.':'';}
 function load(){try{ids=readFavorites();meta=readFavoritesMeta();unreadable=false;get('[data-favs-storage-error]').hidden=true;}catch{unreadable=true;get('[data-favs-storage-error]').hidden=false;say('Saved data could not be read. We have not changed it.');}render();}
 function save(next:string[]){if(unreadable)throw new Error('Read or back up your stored record before changing favorites.');if(designPreview){exampleIds=cleanFavoriteIds(next);load();}else writeFavorites(next);}
 function reflectSelection(){root!.querySelectorAll<HTMLInputElement>('[data-favs-pick]').forEach(e=>{const checked=entries.some(r=>r.id===e.dataset.favsPick);e.checked=checked;e.closest('.favs-card')?.classList.toggle('is-selected',checked);e.nextElementSibling!.textContent=checked?'Selected':'Select';});}
 function render(){
  get('[data-favs-loading]').hidden=true;get('[data-favs-count]').textContent=unreadable?'Storage needs attention':`${ids.length} saved · ${designPreview?'Example data':'This device'}`;
  const available=ids.map(id=>records.get(id)).filter(Boolean),unknown=ids.filter(id=>!records.has(id));
  root!.classList.toggle('is-empty',!available.length);get<HTMLElement>('.favs-toolbar').hidden=unreadable||!available.length;filterHost.toggleAttribute('hidden',unreadable||!available.length);get('[data-favs-categories]').hidden=unreadable||!available.length;
  const groups=[...new Set(available.map(i=>i.group))].sort() as string[],cats=get('[data-favs-categories]');cats.replaceChildren();
  const oldCategory=state.category;category.replaceChildren(new Option('All saved types','all'),...groups.map(g=>new Option(g,g)));if(!groups.includes(oldCategory))state.category='all';category.value=draft?.category||state.category;
  for(const group of ['all',...groups]){const count=group==='all'?available.length:available.filter(i=>i.group===group).length,b=button(`${group==='all'?'All':group} ${count}`,'favsCategory',group);b.setAttribute('aria-pressed',String(state.category===group));cats.append(b);}
  const filterCount=Number(state.category!=='all')+Number(state.rarity!=='all');get('[data-favs-filter-count]').hidden=!filterCount;get('[data-favs-filter-count]').textContent=String(filterCount);rarity.value=draft?.rarity||state.rarity;
  const rows=filterFavorites(available,state,meta),displayed=rows.slice(0,shown);grid.replaceChildren();grid.classList.toggle('is-list',view==='list');
  for(const i of displayed){
   const card=node('article','favs-card');card.style.setProperty('--favorite-rarity',`var(--rarity-${i.rarity},#b9c4d2)`);
   const top=node('div','favs-card-top'),tag=node('span','favs-rarity',i.rarity==='none'?'Rarity unknown':i.rarity),remove=button('Remove','favsRemove',i.id);remove.setAttribute('aria-label',`Remove ${i.name} from favorites`);top.append(tag,remove);
   const pic=document.createElement('a');pic.className='favs-card-art';pic.href=i.url;pic.setAttribute('aria-label',`Open ${i.name}`);
   if(i.art){const img=document.createElement('img');img.src=i.art;img.alt='';img.width=160;img.height=125;img.loading='lazy';img.addEventListener('error',()=>{pic.replaceChildren(node('span','favs-muted','Game image unavailable'));});pic.append(img);}else pic.append(node('span','favs-muted','Game image unavailable'));
   const copy=node('div','favs-card-copy'),title=node('h3'),link=document.createElement('a');link.href=i.url;link.textContent=displayName(i.name);title.append(link);copy.append(title);
   const price=node('div','favs-price');price.append(node('span','','Base sale / each'),node('strong','',money(i.sellBase)));copy.append(price);
   copy.append(node('p','favs-card-size',i.width&&i.height?`${i.width}×${i.height} · stack ${i.stack??'Unknown'}`:'Inventory size unknown'));
   if(!i.available)copy.append(node('p','favs-muted','Unavailable in the current tool data.'));
   // Full reference details remain on the linked item page; recent-sort uses saved metadata.
   const label=node('label','favs-pick'),pick=document.createElement('input');pick.type='checkbox';pick.dataset.favsPick=i.id;pick.checked=entries.some(r=>r.id===i.id);pick.setAttribute('aria-label',`Select ${i.name}`);label.append(pick,node('span','','Select for a plan'));copy.append(label);card.append(top,pic,copy);grid.append(card);
  }
  get('[data-favs-results]').textContent=unreadable?'':!available.length&&unknown.length?`${unknown.length} saved records need a check below.`:`Showing ${displayed.length} of ${rows.length}${state.q||state.category!=='all'||state.rarity!=='all'?' matching favorites':''}${state.sort==='recent'?' · Undated saves follow alphabetically.':''}`;
  get('[data-favs-empty]').hidden=unreadable||ids.length>0;get('[data-favs-no-results]').hidden=unreadable||!available.length||rows.length>0;get<HTMLButtonElement>('[data-favs-more]').hidden=displayed.length>=rows.length;
  const unknownPanel=get('[data-favs-unknown]'),unknownList=get('[data-favs-unknown-list]');unknownPanel.hidden=!unknown.length;unknownList.replaceChildren();for(const id of unknown){const li=node('li');const remove=button('Remove record','favsRemove',id);remove.setAttribute('aria-label',`Remove saved record ${id}`);li.append(node('code','',id),remove);unknownList.append(li);}
  for(const selector of ['[data-favs-export]','[data-favs-copy]','[data-favs-clear-all]'])get<HTMLButtonElement>(selector).disabled=unreadable||!ids.length;
  get<HTMLButtonElement>('[data-favs-remove-selected]').disabled=unreadable||!entries.length;
  get<HTMLButtonElement>('[data-favs-preview-import]').disabled=unreadable;
  entries=entries.filter(e=>ids.includes(e.id)&&records.has(e.id));renderPlan();
 }
 function result(kind:string){return favoriteToolPlan(entries,records,items,weapons,data.levels,kind,kind==='loot'?1:Number(level.value));}
 function renderPlan(refreshRows=true){
  const active=!!entries.length,focus=plan.contains(document.activeElement)?document.activeElement?.getAttribute('aria-label'):null;
  get('[data-favs-plan-empty]').hidden=active;get('[data-favs-plan-filled]').hidden=!active;bar.hidden=!active;
  get('[data-favs-bar-count]').textContent=`${entries.length} selected`;
  get('[data-favs-selected-count]').textContent=`${entries.length} item ${entries.length===1?'type':'types'} selected`;
  if(refreshRows){
   selected.replaceChildren();
   for(const row of entries){
    const i=records.get(row.id),line=node('div','favs-selected-row');line.dataset.favsSelectedId=row.id;
    if(i.art){const img=document.createElement('img');img.className='favs-selected-art';img.src=i.art;img.alt='';img.width=52;img.height=60;img.addEventListener('error',()=>img.hidden=true);line.append(img);}
    line.append(node('h4','',displayName(i.name)));
    const remove=button('Remove','favsUnselect',i.id);remove.className='favs-unselect';remove.setAttribute('aria-label',`Unselect ${i.name}`);line.append(remove);
    const controls=node('div','favs-quantity'),minus=button('−','favsAdjust',i.id),plus=button('+','favsAdjust',i.id),input=document.createElement('input');
    minus.dataset.delta='-1';plus.dataset.delta='1';minus.setAttribute('aria-label',`Decrease ${i.name} quantity`);plus.setAttribute('aria-label',`Increase ${i.name} quantity`);
    input.type='number';input.min='1';input.max='1000000';input.step='1';input.inputMode='numeric';input.value=String(row.qty);input.dataset.favsQuantity=i.id;input.setAttribute('aria-label',`Quantity for ${i.name}`);
    controls.append(minus,input,plus);line.append(controls,node('strong','favs-line-value'));selected.append(line);
   }
  }
  for(const row of entries){
   const line=[...selected.querySelectorAll<HTMLElement>('[data-favs-selected-id]')].find(e=>e.dataset.favsSelectedId===row.id)!;
   line.querySelector<HTMLButtonElement>('[data-delta="-1"]')!.disabled=row.qty===1;
   line.querySelector<HTMLButtonElement>('[data-delta="1"]')!.disabled=row.qty===1000000;
   const estimate=favoriteToolPlan([row],records,items,weapons,data.levels,'sale',Number(level.value)).estimate;
   line.querySelector('.favs-line-value')!.textContent=estimate?money(estimate.total):'Unknown';
  }
  if(active){
   const sale=result('sale'),pack=result('inventory'),combat=result('weapons'),loot=result('loot');
   const cells=pack.accepted.reduce((n:number,r:any)=>{const i=items.get(r.id);return n+Math.ceil(r.qty/i.stack)*i.width*i.height;},0);
   const pieces=entries.reduce((n,r)=>n+r.qty,0),allPack=pack.accepted.length===entries.length,allSale=sale.accepted.length===entries.length;
   const weaponPlan=!!combat.url&&combat.accepted.length===entries.length;
   plan.classList.toggle('is-weapon-plan',weaponPlan);get('.favs-plan-actions').classList.toggle('is-weapon-plan',weaponPlan);
   const combatButton=get<HTMLButtonElement>('[data-favs-tool="weapons"]');if(weaponPlan)get('.favs-plan-actions').prepend(combatButton);else get('[data-favs-tool="inventory"]').after(combatButton);
   get('[data-favs-total]').textContent=sale.estimate?money(sale.estimate.total):'Unknown';
   get('[data-favs-total-label]').textContent=(allSale?'':'Supported ')+(Number(level.value)===1?'Base total':'Estimated sale total');
   const sizeNote=pack.accepted.length?`${cells.toLocaleString('en-US')} ${allPack?'cells':'known cells'} before packing`:'Size not available';
   get('[data-favs-plan-note]').textContent=`${pieces.toLocaleString('en-US')} ${pieces===1?'piece':'pieces'} · ${sizeNote}`;
   get('[data-favs-bar-summary]').textContent=`${sale.estimate?money(sale.estimate.total):'Value unknown'} · ${pack.accepted.length?cells.toLocaleString('en-US')+(allPack?' cells':' known cells'):'size unknown'}`;
   get('[data-favs-eligibility]').textContent=`${sale.url?'✓ ':''}${sale.accepted.length}/${entries.length} sale-ready · ${pack.url?'✓ ':''}${pack.accepted.length}/${entries.length} bag-ready`;
   const support=get('[data-favs-support-note]'),weaponCount=entries.filter(r=>records.get(r.id)?.weaponId).length;
   const notes=[];
   if(!allSale||!allPack)notes.push('Unknown values and unsupported sizes are excluded. Preview a tool to see which items it can use.');
   if(weaponCount&&!combat.url)notes.push(combat.error);
   support.textContent=notes.join(' ');support.hidden=!notes.length;
   const actions:{[key:string]:any}={sale,inventory:pack,weapons:combat,loot};
   for(const [kind,r] of Object.entries(actions)){
    const action=get<HTMLButtonElement>(`[data-favs-tool="${kind}"]`);action.disabled=!r.url;
    if(kind==='weapons')action.hidden=!combat.url;
   }
  }else{
   plan.classList.remove('is-weapon-plan');
   if(planDialog.open)planDialog.close();
  }
  if(planRestored&&!designPreview)try{sessionStorage.setItem('rr_favorites_selection_v1',JSON.stringify({entries,level:Number(level.value)}));}catch{if(!sessionWarning){say('This selection cannot be kept after navigation in this browser. Your favorites are still saved.');sessionWarning=true;}}
  reflectSelection();reflectQuantityError();get<HTMLButtonElement>('[data-favs-remove-selected]').disabled=unreadable||!active;
  if(refreshRows&&focus)[...plan.querySelectorAll<HTMLElement>('[aria-label]')].find(e=>e.getAttribute('aria-label')===focus)?.focus({preventScroll:true});
 }
 function removeIds(removing:string[]){const current=readFavorites(),removed=current.filter(id=>removing.includes(id));undo=removed;undoMeta=readFavoritesMeta();save(current.filter(id=>!removing.includes(id)));get('[data-favs-undo]').hidden=!removed.length;get('[data-favs-undo-message]').textContent=`Removed ${removed.length} saved records.`;say(`Removed ${removed.length} favorites. Undo is available below the list.`);}
 function confirm(title:string,message:string,details:string[],action:()=>void,label='Confirm'){
  returnFocus=document.activeElement as HTMLElement;get('#favs-confirm-title').textContent=title;get('[data-favs-confirm-message]').textContent=message;const box=get('[data-favs-confirm-details]');box.replaceChildren();for(const text of details)box.append(node('p','',text));get('[data-favs-confirm]').textContent=label;pending=action;confirmDialog.showModal();get<HTMLElement>('[data-favs-cancel]').focus();
 }
 function download(text:string,name:string){const url=URL.createObjectURL(new Blob([text],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);}
 function safe(action:()=>void){try{action();}catch(error){say((error as Error).message||'This browser could not complete the action. Your saved data was not replaced.');}}
 root.addEventListener('change',e=>{const t=e.target as HTMLInputElement;if(t.dataset.favsPick){safe(()=>{if(t.checked){if(entries.length>=64){t.checked=false;throw new Error('Choose up to 64 item types for one tool plan.');}if(!entries.some(r=>r.id===t.dataset.favsPick))entries.push({id:t.dataset.favsPick!,qty:1});}else entries=entries.filter(r=>r.id!==t.dataset.favsPick);renderPlan();say(`${entries.length} item types selected.`);});}});
 root.addEventListener('input',e=>{const t=e.target as HTMLInputElement;if(!t.dataset.favsQuantity)return;t.setCustomValidity('');if(!validQty(t.valueAsNumber)){t.setCustomValidity('Use a whole quantity from 1 to 1,000,000.');reflectQuantityError();return;}entries=entries.map(r=>r.id===t.dataset.favsQuantity?{...r,qty:t.valueAsNumber}:r);renderPlan(false);});
 root.addEventListener('click',e=>{const b=(e.target as Element).closest<HTMLElement>('[data-favs-remove],[data-favs-category],[data-favs-unselect],[data-favs-adjust],[data-favs-tool]');if(!b)return;safe(()=>{
  if(b.dataset.favsRemove){removeIds([b.dataset.favsRemove]);get<HTMLElement>('[data-favs-restore]').focus({preventScroll:true});}
  if(b.dataset.favsCategory){state.category=b.dataset.favsCategory;shown=24;render();[...get('[data-favs-categories]').querySelectorAll<HTMLElement>('button')].find(x=>x.dataset.favsCategory===state.category)?.focus({preventScroll:true});}
  if(b.dataset.favsUnselect){entries=entries.filter(r=>r.id!==b.dataset.favsUnselect);renderPlan();if(entries.length)selected.querySelector<HTMLButtonElement>('[data-favs-unselect]')?.focus({preventScroll:true});}
  if(b.dataset.favsAdjust){const row=entries.find(r=>r.id===b.dataset.favsAdjust)!;const qty=row.qty+Number(b.dataset.delta);if(!validQty(qty))throw new Error('Use a whole quantity from 1 to 1,000,000.');entries=entries.map(r=>r.id===row.id?{...r,qty}:r);renderPlan();}
  if(b.dataset.favsTool){const invalid=[...plan.querySelectorAll<HTMLInputElement>('input')].find(i=>!i.checkValidity());if(invalid){invalid.reportValidity();return;}const r=result(b.dataset.favsTool);get('[data-favs-tool-summary]').textContent=`${r.accepted.length} supported of ${entries.length} selected. ${r.error||'Review the list below before continuing.'}`;const skipped=get('[data-favs-tool-skipped]');skipped.replaceChildren();for(const x of r.skipped)skipped.append(node('li','',`${x.name}: ${x.reason}`));const a=get<HTMLAnchorElement>('[data-favs-tool-link]');a.hidden=!r.url;if(r.url)a.href=r.url;returnFocus=b;toolDialog.showModal();}
 });});
 search.addEventListener('input',()=>{state.q=search.value;shown=24;render();});sort.addEventListener('change',()=>{state.sort=sort.value;shown=24;render();});level.addEventListener('change',()=>renderPlan(false));
 get('[data-favs-more]').addEventListener('click',()=>{shown+=24;render();});root.querySelectorAll<HTMLElement>('[data-favs-view]').forEach(b=>b.addEventListener('click',()=>{view=b.dataset.favsView!;root!.querySelectorAll<HTMLElement>('[data-favs-view]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));render();}));
 function reset(){if(filterDialog.open){draft={category:'all',rarity:'all'};category.value='all';rarity.value='all';}else{state={q:'',category:'all',rarity:'all',sort:state.sort};search.value='';category.value='all';rarity.value='all';shown=24;render();}}
 root.querySelectorAll('[data-favs-reset]').forEach(b=>b.addEventListener('click',reset));
 form.addEventListener('change',()=>{if(filterDialog.open)draft={category:category.value,rarity:rarity.value};else{state.category=category.value;state.rarity=rarity.value;shown=24;render();}});
 get('[data-favs-open-filters]').addEventListener('click',()=>{draft={category:state.category,rarity:state.rarity};category.value=state.category;rarity.value=state.rarity;filterDialog.append(form);filterDialog.showModal();category.focus();});get('[data-favs-close-filters]').addEventListener('click',()=>filterDialog.close());
 filterDialog.addEventListener('close',()=>{filterHost.append(form);draft=null;category.value=state.category;rarity.value=state.rarity;const opener=get<HTMLElement>('[data-favs-open-filters]');(opener.getClientRects().length?opener:rarity).focus({preventScroll:true});});form.addEventListener('submit',e=>{e.preventDefault();state.category=category.value;state.rarity=rarity.value;draft=null;shown=24;render();filterDialog.close();});
 get('[data-favs-clear-selection]').addEventListener('click',()=>{entries=[];renderPlan();if(planDialog.open)planDialog.close();});
 get('[data-favs-open-plan]').addEventListener('click',()=>{if(matchMedia('(max-width:900px)').matches){planDialog.append(plan);planDialog.showModal();get<HTMLElement>('[data-favs-close-plan]').focus({preventScroll:true});}else document.getElementById('favorite-plan')!.scrollIntoView({block:'start'});});get('[data-favs-close-plan]').addEventListener('click',()=>planDialog.close());planDialog.addEventListener('close',()=>{planHost.append(plan);renderPlan();const opener=get<HTMLElement>('[data-favs-open-plan]');(opener.getClientRects().length?opener:entries.length?get<HTMLElement>('[data-favs-clear-selection]'):search).focus({preventScroll:true});});
 get('[data-favs-open-import]').addEventListener('click',()=>{get('[data-favs-import-status]').textContent='';importDialog.showModal();});get('[data-favs-close-import]').addEventListener('click',()=>importDialog.close());importDialog.addEventListener('close',()=>get<HTMLElement>('[data-favs-open-import]').focus({preventScroll:true}));
 get('[data-favs-open-manage]').addEventListener('click',()=>manageDialog.showModal());get('[data-favs-close-manage]').addEventListener('click',()=>manageDialog.close());manageDialog.addEventListener('close',()=>get<HTMLElement>('[data-favs-open-manage]').focus({preventScroll:true}));
 get('[data-favs-clear-all]').addEventListener('click',()=>confirm('Clear your favorites?',`Remove all ${ids.length} saved records in this browser? Server timers and saved tool plans will be kept.`,['Export a backup first if you want to keep a copy.'],()=>removeIds([...ids]),'Clear favorites'));
 get('[data-favs-remove-selected]').addEventListener('click',()=>confirm('Remove selected favorites?',`Remove ${entries.length} selected records from your saved list?`,[],()=>removeIds(entries.map(e=>e.id)),'Remove selected'));
 get('[data-favs-restore]').addEventListener('click',()=>safe(()=>{const restore=[...undo];save([...readFavorites(),...restore]);const updated=readFavoritesMeta();for(const id of restore)if(undoMeta[id])updated[id]=undoMeta[id];else delete updated[id];if(designPreview)exampleMeta=updated;else try{workspaceStorage().setItem('rr_favorites_meta_v1',JSON.stringify(updated));}catch{}undo=[];get('[data-favs-undo]').hidden=true;load();say('Removed favorites restored. Other new favorites were kept.');}));
 get('[data-favs-confirm]').addEventListener('click',()=>{try{pending?.();confirmDialog.close();if(importDialog.open){importDialog.close();returnFocus=get('[data-favs-open-import]');}if(manageDialog.open){manageDialog.close();returnFocus=get('[data-favs-restore]');}}catch(error){get('[data-favs-confirm-message]').textContent=(error as Error).message;}});get('[data-favs-cancel]').addEventListener('click',()=>confirmDialog.close());confirmDialog.addEventListener('close',()=>{pending=null;if(returnFocus?.isConnected)returnFocus.focus({preventScroll:true});});get('[data-favs-close-tool]').addEventListener('click',()=>toolDialog.close());toolDialog.addEventListener('close',()=>{if(returnFocus?.isConnected)returnFocus.focus({preventScroll:true});});
 get('[data-favs-export]').addEventListener('click',()=>safe(()=>{download(favoriteBackup(readFavorites()),designPreview?'rob-run-favorites-example.json':'rob-run-favorites.json');say(designPreview?'Example backup download requested. Your saved list was not changed.':'Backup download requested. It contains saved item IDs, not tool plans.');}));
 get('[data-favs-raw]').addEventListener('click',()=>safe(()=>{download(designPreview?favoriteBackup(exampleIds):workspaceStorage().getItem('rr_favorites')||'[]','rob-run-favorites-stored-record.json');say('Stored record download requested.');}));get('[data-favs-retry]').addEventListener('click',load);
 get('[data-favs-copy]').addEventListener('click',async()=>{try{await navigator.clipboard.writeText(readFavorites().map(id=>records.get(id)?.name||id).join('\n'));say('Item list copied.');}catch{say('Clipboard unavailable. Export a backup instead.');}});
 get<HTMLInputElement>('[data-favs-file]').addEventListener('change',async e=>{const file=(e.target as HTMLInputElement).files?.[0];if(!file)return;if(file.size>backupByteLimit){say('Choose a JSON backup smaller than 200 KB.');return;}try{importText.value=await file.text();say('File read locally. Choose Preview import to review changes.');}catch{say('This file could not be read. Paste its JSON instead.');}});
 get('[data-favs-preview-import]').addEventListener('click',()=>safe(()=>{const source=importText.value,preview=parseFavoriteBackup(source,readFavorites(),new Set(records.keys()));confirm('Preview favorites import',`${preview.added.length} new · ${preview.duplicates} already saved · ${preview.unknown.length} unrecognized IDs.`,[preview.added.length?preview.added.slice(0,8).map((id:string)=>records.get(id)?.name||id).join(', '):'There are no new records.', 'Unrecognized IDs are retained for review. Existing favorites and tool plans are kept.'],()=>{const current=readFavorites(),fresh=parseFavoriteBackup(source,current,new Set(records.keys()));save(fresh.merged);say(`Merged ${fresh.added.length} new favorites. Existing favorites were kept.`);},'Merge favorites');}));
 window.addEventListener(FAVORITES_EVENT,load);window.addEventListener('storage',e=>{if(e.key===null||e.key==='rr_favorites'||e.key==='rr_favorites_meta_v1')load();});window.addEventListener('pageshow',load);
 matchMedia('(min-width:901px)').addEventListener('change',e=>{if(e.matches&&filterDialog.open)filterDialog.close();if(e.matches&&planDialog.open)planDialog.close();});
 new ResizeObserver(()=>document.documentElement.style.setProperty('--favs-bar-height',bar.hidden?'0px':`${bar.getBoundingClientRect().height+16}px`)).observe(bar);
 load();
 if(designPreview){get('[data-favs-preview-notice]').hidden=false;entries=[{id:'gold_bar_1',qty:4},{id:'ring_7',qty:1}];}
 else try{const saved=JSON.parse(sessionStorage.getItem('rr_favorites_selection_v1')||'null');if(saved&&Array.isArray(saved.entries)&&saved.entries.length<=64&&!unreadable){entries=saved.entries.filter((r:any)=>ids.includes(r.id)&&records.has(r.id)&&validQty(r.qty)).filter((r:any,n:number,a:any[])=>a.findIndex(x=>x.id===r.id)===n);if([1,2,3,4,5].includes(saved.level))level.value=String(saved.level);}}catch{}
 planRestored=true;renderPlan();
}
