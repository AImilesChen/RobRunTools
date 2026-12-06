function initBarter(root: HTMLElement) {
  const all = <T extends HTMLElement>(selector: string) => Array.from(root.querySelectorAll<T>(selector));
  const panels = all<HTMLElement>('[data-offer]');
  const rewards = all<HTMLAnchorElement>('[data-reward]');
  const modes = all<HTMLButtonElement>('[data-mode]');
  const search = root.querySelector<HTMLInputElement>('#find-reward')!;
  const held = root.querySelector<HTMLSelectElement>('#held-item')!;
  const notice = root.querySelector<HTMLElement>('#match-notice')!;
  const params = new URLSearchParams(location.search);
  let mode = params.has('have') ? 'have' : 'want';
  const initial = params.get('have');
  if(initial){
    if(!Array.from(held.options).some(o=>o.value===initial)){
      const unknown=new Option('Unknown item variant', initial);
      held.add(unknown);
    }
    held.value=initial;
  }
  let preferred = params.get('trade') || location.hash.replace('#offer-','');
  const wanted = params.get('want') || '';
  search.value = rewards.find(r=>r.dataset.reward===wanted)?.dataset.label || wanted;
  const related=root.querySelector<HTMLButtonElement>('#related-variant')!;
  const owned = new Map<string, number>();
  const draftKey='rr_barter_quantities_v1';
  const ingredientIds=new Set(all('[data-ingredient]').map(row=>row.dataset.ingredient!));
  const targets = new Map<string,number>();
  const outputIds=new Set(panels.map(panel=>panel.dataset.output!));
  try{
    const draft=JSON.parse(sessionStorage.getItem(draftKey)||'null');
    for(const [id,n] of Object.entries(draft?.targets??{})){
      if(outputIds.has(id) && typeof n==='number' && Number.isInteger(n) && n>=1 && n<=999)targets.set(id,n);
    }
    for(const [id,n] of Object.entries(draft?.owned??{})){
      if(ingredientIds.has(id) && typeof n==='number' && Number.isInteger(n) && n>0 && n<=999999999) owned.set(id,n);
    }
  }catch{}
  function storeQuantities(){
    try{sessionStorage.setItem(draftKey,JSON.stringify({targets:Object.fromEntries(targets),owned:Object.fromEntries(owned)}));}catch{}
  }
  const past=all('[data-past]');
  const pastMatches=root.querySelector<HTMLElement>('#past-matches')!;
  const normalize=(s:string)=>s.trim().toLowerCase().replace(/[’']/g,'').replace(/armour/g,'armor');

  const clamp = (el: HTMLInputElement, min:number) => Math.min(Number(el.max), Math.max(min, Math.floor(Number(el.value)||min)));
  function updateBill(panel:HTMLElement) {
    const target=targets.get(panel.dataset.output!) || 1;
    const missing:string[]=[];
    const qty=panel.querySelector<HTMLInputElement>('[data-target]')!;
    if (document.activeElement!==qty) qty.value=String(target);
    for (const row of panel.querySelectorAll<HTMLElement>('[data-ingredient]')) {
      const id=row.dataset.ingredient!;
      const amount=Number(row.dataset.count)*target;
      const input=row.querySelector<HTMLInputElement>('[data-owned]')!;
      const have=owned.get(id)||0;
      if(document.activeElement!==input) input.value=String(have);
      const format=(n:number)=>(id==='cash_1'?'$':'')+n.toLocaleString('en-US');
      row.querySelector<HTMLElement>('[data-total]')!.textContent=format(amount);
      if(have<amount) missing.push(id==='cash_1'?format(amount-have):format(amount-have)+' × '+row.querySelector('.ingredient-name strong')!.textContent);
    }
    const summary=panel.querySelector<HTMLElement>('[data-shortfall]')!;
    summary.classList.toggle('ready',!missing.length);
    summary.textContent=missing.length?'Still needed: '+missing.join(' + '):'Ready to trade · all requirements covered.';
  }
  function render(sync=true) {
    modes.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===mode)));
    document.getElementById('want-field')!.hidden=mode!=='want';
    document.getElementById('have-field')!.hidden=mode!=='have';
    const q=normalize(search.value);
    const matches=panels.filter(p=>mode==='have'
      ? !held.value || p.dataset.ingredients!.split(' ').includes(held.value)
      : !q || normalize(p.querySelector('h3')!.textContent+' '+p.dataset.output).includes(q));
    const selected=matches.find(p=>p.dataset.offer===preferred)||matches[0];
    preferred=selected?.dataset.offer||'';
    rewards.forEach(a=>{
      a.hidden=!matches.some(p=>p.dataset.output===a.dataset.reward);
      if(selected?.dataset.output===a.dataset.reward) a.setAttribute('aria-current','true'); else a.removeAttribute('aria-current');
    });
    panels.forEach(p=>p.hidden=p!==selected);
    if(selected) updateBill(selected);
    notice.hidden=false;
    notice.textContent=!matches.length?(mode==='have'?'No reviewed trade accepts this exact variant. Check the item’s rarity and fill state.':'No reward matches this search. Try Drill, Decoder or ID Card.') :
      mode==='have'&&held.value?matches.length+' matching trade '+(matches.length===1?'route':'routes')+' for this item.':'';
    const historical=past.filter(p=>mode==='have'?held.value===p.dataset.pastInput : q && normalize(p.dataset.label+' '+p.dataset.past).includes(q));
    pastMatches.replaceChildren();
    for(const record of historical){
      const link=document.createElement('a');
      link.href='#'+record.id;
      link.textContent=record.dataset.label+' · '+record.dataset.status+' — read trade history →';
      pastMatches.append(link);
    }
    pastMatches.hidden=!historical.length;
    if(historical.length && !matches.length)notice.textContent='This trade appears in the historical records only.';
    notice.hidden=!notice.textContent;
    root.querySelector<HTMLElement>('.exchange-grid')!.hidden=!matches.length;
    related.hidden=true;
    if(mode==='have' && !matches.length && held.value){
      const family=held.value.replace(/_\d+(_(full|cumulative))?$/,'');
      const alternative=Array.from(held.options).find(o=>o.value.startsWith(family+'_') && panels.some(p=>p.dataset.ingredients!.split(' ').includes(o.value)));
      if(alternative){
        related.dataset.variant=alternative.value;
        related.textContent='See trades for '+alternative.text;
        related.hidden=false;
      }
    }
    if(sync){
      const url=new URL(location.href);
      for(const key of ['have','want','trade'])url.searchParams.delete(key);
      if(mode==='have')url.searchParams.set('have',held.value);
      if(mode==='want'&&search.value)url.searchParams.set('want',search.value);
      if(preferred)url.searchParams.set('trade',preferred);
      if(url.hash.startsWith('#offer-'))url.hash='';
      history.replaceState(null,'',url);
    }
  }
  modes.forEach(b=>b.addEventListener('click',()=>{mode=b.dataset.mode!;render();}));
  related.addEventListener('click',()=>{held.value=related.dataset.variant!;render();held.focus();});
  search.addEventListener('input',()=>render());
  held.addEventListener('change',()=>render());
  root.addEventListener('click',event=>{
    if((event.target as Element).closest('[data-reset]')){
      owned.clear();targets.clear();storeQuantities();
      const panel=panels.find(p=>!p.hidden);
      if(panel)updateBill(panel);
      return;
    }
    const link=(event.target as Element).closest<HTMLAnchorElement>('a[data-reward],a[data-route]');
    if(!link||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
    event.preventDefault();
    if(link.dataset.route){
      preferred=link.dataset.route;
      if(mode==='have' && held.value && !panels.find(p=>p.dataset.offer===preferred)!.dataset.ingredients!.split(' ').includes(held.value)){
        mode='want';search.value=panels.find(p=>p.dataset.offer===preferred)!.querySelector('h3')!.textContent||'';
      }
    } else {
      preferred=panels.find(p=>p.dataset.output===link.dataset.reward && (mode!=='have'||!held.value||p.dataset.ingredients!.split(' ').includes(held.value)))!.dataset.offer!;
    }
    render();
    const selected=panels.find(p=>!p.hidden)!;
    if(link.dataset.route)selected.querySelector<HTMLAnchorElement>('[aria-current="true"]')?.focus({preventScroll:true});
    else if(matchMedia('(max-width: 760px)').matches){selected.tabIndex=-1;selected.focus();}
  });
  root.addEventListener('input',event=>{
    const field=event.target as HTMLInputElement;
    const panel=field.closest<HTMLElement>('[data-offer]');
    if(!panel||field.type!=='number')return;
    if(field.hasAttribute('data-target'))targets.set(panel.dataset.output!,clamp(field,1));
    else owned.set(field.closest<HTMLElement>('[data-ingredient]')!.dataset.ingredient!,clamp(field,0));
    storeQuantities();
    updateBill(panel);
  });
  root.addEventListener('change',event=>{
    const field=event.target as HTMLInputElement;
    if(field.type==='number')field.value=String(clamp(field,field.hasAttribute('data-target')?1:0));
  });
  all('[data-enhance]').forEach(el=>el.hidden=false);
  render(false);
}
const root=document.querySelector<HTMLElement>('main.barter');
if(root)initBarter(root);
