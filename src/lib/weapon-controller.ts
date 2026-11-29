import {filterWeapons,toggleWeaponSelection,weaponPageUrl,weaponPageSize,weaponPlan} from './weapon-catalog-model.mjs';
import {workspaceUrl} from './workspace-state.mjs';
import {readFavorites,toggle} from './favorites';

const root=document.querySelector<HTMLElement>('[data-weapons-hub]');
if(root){
 const weapons=JSON.parse(document.getElementById('weapon-catalog-data')!.textContent||'[]') as any[];
 const byId=new Map(weapons.map(w=>[w.id,w])),validIds=new Set(byId.keys());
 const grid=root.querySelector<HTMLElement>('[data-weapon-grid]')!,table=root.querySelector<HTMLElement>('[data-weapon-table]')!,body=table.querySelector('tbody')!;
 const cards=new Map([...grid.querySelectorAll<HTMLElement>('[data-weapon-card]')].map(e=>[e.dataset.weaponCard!,e]));
 const rows=new Map([...body.querySelectorAll<HTMLElement>('[data-weapon-row]')].map(e=>[e.dataset.weaponRow!,e]));
 const form=root.querySelector<HTMLFormElement>('[data-weapon-filters]')!,host=root.querySelector<HTMLElement>('.arsenal-filter-host')!,dialog=root.querySelector<HTMLDialogElement>('[data-weapon-filter-dialog]')!;
 const search=root.querySelector<HTMLInputElement>('#weapon-search')!,sort=root.querySelector<HTMLSelectElement>('[data-weapon-sort]')!,feedback=root.querySelector<HTMLElement>('[data-weapon-feedback]')!,pager=root.querySelector<HTMLElement>('[data-weapon-pagination]')!;
 const fields={type:form.elements.namedItem('type') as HTMLSelectElement,rarity:form.elements.namedItem('rarity') as HTMLSelectElement,mk:form.elements.namedItem('mk') as HTMLSelectElement,max:form.elements.namedItem('max') as HTMLInputElement,favorites:form.elements.namedItem('favorites') as HTMLInputElement};
 const params=new URLSearchParams(location.search),allowed=(v:string|null,values:string[],fallback:string)=>v&&values.includes(v)?v:fallback;
 let favorites:string[]=[];
 try{favorites=readFavorites();}catch{feedback.textContent='Saved favorites could not be read. Browsing and comparison still work.';}
 const state={q:(params.get('q')||'').slice(0,100),type:allowed(params.get('type'),['all','rifle','smg','pistol','shotgun','machine-gun'],'all'),rarity:allowed(params.get('rarity'),['all','uncommon','epic','legendary','exotic'],'all'),mk:allowed(params.get('mk'),['all','latest','1','2','3'],'all'),max:'',favorites:params.get('favorites')==='1',sort:allowed(params.get('sort'),[...sort.options].map(o=>o.value),'name'),dir:allowed(params.get('dir'),['asc','desc'],''),view:allowed(params.get('view'),['cards','table'],'cards')};
 const rawMax=params.get('max');if(rawMax!==null&&/^\d{1,10}$/.test(rawMax)&&Number(rawMax)<=1e9)state.max=rawMax;
 let page=Math.max(1,Math.floor(Number(params.get('p'))||Number(root.dataset.initialPage)||1));
 let selected:string[]=[];
 try{const saved=JSON.parse(sessionStorage.getItem('rr_weapon_shortlist_v1')||'[]');if(Array.isArray(saved))selected=[...new Set(saved.filter(id=>typeof id==='string'&&validIds.has(id)))].slice(0,4) as string[];}catch{feedback.textContent='This tab could not restore its shortlist. You can build a new one below.';}
 search.value=state.q;sort.value=state.sort;for(const key of ['type','rarity','mk','max'] as const)fields[key].value=state[key];fields.favorites.checked=state.favorites;
 root.querySelectorAll<HTMLButtonElement>('button[disabled]').forEach(button=>button.disabled=false);
 function query(){const q=new URLSearchParams();for(const key of ['q','type','rarity','mk','max','sort','view','dir'] as const){const value=state[key];if(value&&value!=='all'&&!(key==='sort'&&value==='name')&&!(key==='view'&&value==='cards'))q.set(key,value);}if(state.favorites)q.set('favorites','1');return q;}
 function remember(){const q=query();if(page!==Number(root!.dataset.initialPage))q.set('p',String(page));history.replaceState(null,'',location.pathname+(q.size?'?'+q:'')+location.hash);}
 function refreshFavorites(){root!.querySelectorAll<HTMLButtonElement>('[data-weapon-favorite]').forEach(button=>{const active=favorites.includes(button.dataset.weaponFavorite!);button.setAttribute('aria-pressed',String(active));button.textContent=active?'★':'☆';button.setAttribute('aria-label',`${active?'Unfavorite':'Favorite'} ${weapons.find(w=>w.catalogId===button.dataset.weaponFavorite)?.name||'weapon'}`);});}
 function render(){
  const filtered=filterWeapons(weapons,state,favorites),pages=Math.ceil(filtered.length/weaponPageSize);page=Math.min(page,Math.max(1,pages));
  cards.forEach(e=>e.hidden=true);rows.forEach(e=>e.hidden=true);
  filtered.forEach((w:any,i:number)=>{const card=cards.get(w.id)!,row=rows.get(w.id)!,hidden=i<(page-1)*weaponPageSize||i>=page*weaponPageSize;card.hidden=hidden;row.hidden=hidden;grid.append(card);body.append(row);});
  grid.hidden=state.view!=='cards';table.hidden=state.view!=='table';root!.querySelector<HTMLElement>('[data-weapon-empty]')!.hidden=filtered.length>0;
  root!.querySelector('[data-weapon-count]')!.textContent=`${filtered.length} ${filtered.length===1?'weapon':'weapons'}${pages?' · page '+page+' of '+pages:''}`;
  root!.querySelectorAll<HTMLButtonElement>('[data-weapon-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.weaponView===state.view)));
  root!.querySelectorAll<HTMLButtonElement>('[data-weapon-class]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.weaponClass===state.type)));
  root!.querySelectorAll<HTMLElement>('[data-weapon-sort-heading]').forEach(h=>{const match=h.dataset.weaponSortHeading===(state.sort==='price-desc'?'price':state.sort);h.setAttribute('aria-sort',match?((state.dir||((state.sort==='name'||state.sort==='price')?'asc':'desc'))==='asc'?'ascending':'descending'):'none');});
  const descriptions=[state.q&&`“${state.q}”`,state.type!=='all'&&fields.type.selectedOptions[0].textContent,state.rarity!=='all'&&fields.rarity.selectedOptions[0].textContent,state.mk!=='all'&&fields.mk.selectedOptions[0].textContent,state.max!==''&&`Buy ≤ $${Number(state.max).toLocaleString('en-US')}`,state.favorites&&'Favorites only'].filter(Boolean);
  const active=root!.querySelector<HTMLElement>('[data-weapon-active]')!;active.hidden=!descriptions.length;active.textContent=descriptions.join(' · ');
  pager.replaceChildren();for(let i=1;i<=pages;i++){const a=document.createElement('a'),q=query();a.href=weaponPageUrl(i)+(q.size?'?'+q:'')+'#arsenal';a.textContent=String(i);a.setAttribute('aria-label',`Weapon page ${i}`);if(i===page)a.setAttribute('aria-current','page');pager.append(a);}
  refreshFavorites();remember();
 }
 const shortlist=root.querySelector<HTMLElement>('[data-weapon-shortlist]')!,selectionList=root.querySelector<HTMLUListElement>('[data-weapon-selected-list]')!,compare=root.querySelector<HTMLAnchorElement>('[data-weapon-compare-link]')!;
 function renderSelection(persist=true){
  shortlist.hidden=!selected.length;root!.querySelector('[data-weapon-selected-count]')!.textContent=`${selected.length}/4`;
  selectionList.replaceChildren();for(const id of selected){const w=byId.get(id),li=document.createElement('li'),img=document.createElement('img'),name=document.createElement('span'),remove=document.createElement('button');img.src=w.art;img.alt='';img.width=55;img.height=40;name.textContent=w.name;remove.type='button';remove.textContent='×';remove.setAttribute('aria-label',`Remove ${w.name} from comparison`);remove.addEventListener('click',()=>{selected=selected.filter(x=>x!==id);renderSelection();root!.querySelector<HTMLButtonElement>(`[data-weapon-select="${id}"]`)?.focus();});li.append(img,name,remove);selectionList.append(li);}
  root!.querySelectorAll<HTMLButtonElement>('[data-weapon-select]').forEach(b=>{const active=selected.includes(b.dataset.weaponSelect!);b.setAttribute('aria-pressed',String(active));b.textContent=active?'✓ Selected':'+ Compare';b.setAttribute('aria-label',`${active?'Remove':'Add'} ${byId.get(b.dataset.weaponSelect!).name} ${active?'from':'to'} comparison`);});
  const enabled=selected.length>=2;compare.setAttribute('aria-disabled',String(!enabled));compare.tabIndex=enabled?0:-1;compare.href=enabled?workspaceUrl(weaponPlan(selected)):'/tools/weapon-compare/';compare.textContent=selected.length>2?`Compare ${selected.length} stats ↗`:'Compare weapons ↗';root!.querySelector('[data-weapon-shortlist-note]')!.textContent=enabled?(selected.length===2?'Pair ready · choose a combat situation.':'Ready for side-by-side attributes.'):'Select another weapon to compare.';
  if(persist)try{sessionStorage.setItem('rr_weapon_shortlist_v1',JSON.stringify(selected));}catch{feedback.textContent='Shortlist works for this page, but this tab cannot save it for navigation.';}
 }
 root.querySelectorAll<HTMLButtonElement>('[data-weapon-select]').forEach(b=>b.addEventListener('click',()=>{const result=toggleWeaponSelection(selected,b.dataset.weaponSelect,validIds);selected=result.ids;feedback.textContent=result.error||`${selected.length} weapon${selected.length===1?'':'s'} in your shortlist.`;renderSelection();}));
 root.querySelector('[data-weapon-clear-selection]')!.addEventListener('click',()=>{selected=[];renderSelection();feedback.textContent='Comparison shortlist cleared.';});compare.addEventListener('click',e=>{if(selected.length<2)e.preventDefault();});
 root.querySelectorAll<HTMLButtonElement>('[data-weapon-favorite]').forEach(b=>b.addEventListener('click',()=>{try{favorites=toggle(b.dataset.weaponFavorite!);feedback.textContent=favorites.includes(b.dataset.weaponFavorite!)?'Weapon saved in this browser.':'Weapon removed from favorites.';render();}catch{feedback.textContent='This browser could not update favorites. Check its site-data settings and try again.';}}));
 function readFields(){state.q=search.value.slice(0,100);for(const key of ['type','rarity','mk'] as const)state[key]=fields[key].value;state.favorites=fields.favorites.checked;if(fields.max.validity.valid)state.max=fields.max.value;else feedback.textContent='Enter a whole purchase budget from 0 to 1,000,000,000.';page=1;render();}
 search.addEventListener('input',readFields);form.addEventListener('input',readFields);form.addEventListener('change',readFields);
 sort.addEventListener('change',()=>{state.sort=sort.value;state.dir=state.sort==='name'||state.sort==='price'?'asc':'desc';page=1;render();});
 root.querySelectorAll<HTMLButtonElement>('[data-weapon-sort-key]').forEach(b=>b.addEventListener('click',()=>{const same=b.dataset.weaponSortKey===(state.sort==='price-desc'?'price':state.sort),oldDir=state.dir||((state.sort==='name'||state.sort==='price')?'asc':'desc');state.sort=b.dataset.weaponSortKey!;state.dir=same?(oldDir==='asc'?'desc':'asc'):(state.sort==='name'||state.sort==='price'?'asc':'desc');sort.value=state.sort==='price'&&state.dir==='desc'?'price-desc':state.sort;page=1;render();}));
 root.querySelectorAll<HTMLButtonElement>('[data-weapon-view]').forEach(b=>b.addEventListener('click',()=>{state.view=b.dataset.weaponView!;render();}));
 root.querySelectorAll<HTMLButtonElement>('[data-weapon-class]').forEach(b=>b.addEventListener('click',()=>{fields.type.value=state.type===b.dataset.weaponClass?'all':b.dataset.weaponClass!;readFields();document.getElementById('arsenal')!.scrollIntoView({block:'start'});}));
 root.querySelectorAll('[data-weapon-clear]').forEach(b=>b.addEventListener('click',()=>{form.reset();search.value='';feedback.textContent='Filters reset.';readFields();}));
 const openFilters=root.querySelector<HTMLButtonElement>('[data-open-weapon-filters]')!;
 openFilters.addEventListener('click',()=>{dialog.append(form);dialog.showModal();fields.type.focus();});
 root.querySelector('[data-close-weapon-filters]')!.addEventListener('click',()=>dialog.close());
 dialog.addEventListener('close',()=>{host.append(form);openFilters.focus();});
 form.addEventListener('submit',e=>{e.preventDefault();readFields();if(dialog.open)dialog.close();});
 matchMedia('(min-width:1001px)').addEventListener('change',e=>{if(e.matches&&dialog.open)dialog.close();});
 window.addEventListener('storage',e=>{if(e.key==='rr_favorites')try{favorites=readFavorites();render();}catch{feedback.textContent='Saved favorites could not be read.';}});
 new ResizeObserver(()=>document.documentElement.style.setProperty('--weapon-shortlist-height',shortlist.hidden?'0px':`${shortlist.getBoundingClientRect().height+16}px`)).observe(shortlist);
 render();renderSelection(false);
}
