import {FAVORITES_EVENT,getAll,toggle} from './favorites';

function normalized(s:string) {
  return s.normalize('NFKD').toLowerCase().replace(/\p{Diacritic}/gu,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
}

export function setupDirectory(root:HTMLElement){
  const find=(selector:string)=>root.querySelector<HTMLElement>(selector)!;
  const all=(selector:string)=>Array.from(root.querySelectorAll<HTMLElement>(selector));
  const grid=find('[data-results]');
  const input=root.querySelector('input')!;
  const sort=root.querySelector('select')!;
  const tabs=all('[data-filter]');
  const step=Number(root.dataset.step);
  const cargo=root.dataset.directory==='cargo';
  const cars=root.dataset.directory==='vehicles';
  const more=find('.more');
  const extras=find('.morecars');
  const cards=all('[data-entry]').map((node,index)=>({
    node,index,extra:node.parentElement===extras,
    text:normalized(node.dataset.search!),name:node.dataset.name!,
    tags:node.dataset.tags!.split('|'),
    price:Number(node.dataset.price??-1),unit:Number(node.dataset.unit??-1),
    cells:Number(node.dataset.cells??-1),cargo:Number(node.dataset.cargo??-1)
  }));
  const initial=history.state?.directory;
  let filter=tabs.find(t=>t.dataset.filter===initial?.filter)?.dataset.filter??'All';
  let limit=Number.isInteger(initial?.limit)?initial.limit:step;
  input.value=initial?.text??'';
  sort.selectedIndex=initial?.sort>=0 && initial.sort<sort.length?initial.sort:0;
  let previousOrder='';
  function update(){
    const words=normalized(input.value).split(' ');
    const selected=sort.value;
    const level=Number(selected.split(' ')[1]);
    const matches=cards.filter(c=>(filter==='All'||c.tags.includes(filter))&&words.every(w=>c.text.includes(w)));
    if(!cargo && selected!==previousOrder){
      const ordered=cards.filter(c=>!c.extra).sort((a,b)=>{
        switch(selected){
          case 'Name A–Z':return a.name.localeCompare(b.name,'en');
          case 'Lowest buy price':return a.price-b.price;
          case 'Highest buy price':case 'Highest value':return b.price-a.price;
          case 'Value per cell':return b.unit-a.unit;
          case 'Largest trunk':return b.cells-a.cells;
          case 'Most cargo slots':return b.cargo-a.cargo;
          default:return a.index-b.index;
        }
      });
      if(previousOrder || sort.selectedIndex!==0){
        for(const item of ordered)grid.append(item.node);
        const otherRows=cards.filter(c=>c.extra);
        if(selected==='Name A–Z')otherRows.sort((a,b)=>a.name.localeCompare(b.name,'en'));
        for(const item of otherRows)extras.append(item.node);
      }
      previousOrder=selected;
    }
    if(cargo){
      find('[data-level-header]').textContent='Level '+level+' offer';
      for(const field of all('[data-rates]')){
        field.querySelector('[data-level]')!.textContent=String(level);
        field.querySelector('[data-offer]')!.textContent=field.dataset.rates!.split('|')[level-1];
      }
    }
    const active=new Set(matches.map(c=>c.node));
    let shown=0;
    for(const row of grid.querySelectorAll<HTMLElement>('[data-entry]')){
      row.hidden=!active.has(row)||(!cars&&shown>=limit);
      if(!row.hidden)shown++;
    }
    if(extras){
      for(const link of extras.querySelectorAll<HTMLElement>('[data-entry]'))link.hidden=!active.has(link);
      extras.hidden=matches.length===shown;
    }
    grid.hidden=shown===0;
    find('.empty').hidden=matches.length!==0;
    find('[data-count]').textContent=String(matches.length);
    tabs.forEach(tab=>tab.setAttribute('aria-pressed',String(tab.dataset.filter===filter)));
    if(more){
      more.hidden=matches.length<=shown;
      find('[data-progress]').textContent='1–'+shown+' of '+matches.length;
    }
    // Keep the shareable URL canonical. Back/forward restores the user's place in this history entry.
    const directory={text:input.value,filter,limit,sort:sort.selectedIndex};
    try{history.replaceState({...history.state,directory},'')}catch{/* Browser may throttle rapid history writes. */}
  }
  const resetLimit=()=>{limit=step;update()};
  for(const tab of tabs)tab.addEventListener('click',()=>{filter=tab.dataset.filter!;resetLimit()});
  input.addEventListener('input',resetLimit);
  sort.addEventListener('change',cargo?update:resetLimit);
  find('[data-reset]').addEventListener('click',()=>{
    input.value='';filter='All';sort.selectedIndex=0;resetLimit();input.focus();
  });
  find('[data-load]')?.addEventListener('click',()=>{
    const next=grid.querySelectorAll<HTMLElement>('[data-entry]:not([hidden])').length;
    limit+=step;update();
    const firstNew=grid.querySelectorAll<HTMLElement>('[data-entry]:not([hidden])')[next];
    const link=firstNew?.matches('a')?firstNew:firstNew?.querySelector<HTMLElement>('h3 a');
    link?.focus({preventScroll:true});
  });
  const saves=all('.save');
  if(saves.length){
    const refresh=()=>{
      const ids=new Set(getAll());
      for(const button of saves){
        const entry=button.closest<HTMLElement>('[data-entry]')!;
        const saved=ids.has(entry.dataset.entry!);
        button.setAttribute('aria-pressed',String(saved));
        button.setAttribute('aria-label',(saved?'Remove saved item: ':'Save item: ')+entry.dataset.name);
        button.hidden=false;
      }
    };
    grid.addEventListener('click',event=>{
      if(!(event.target instanceof Element))return;
      const entry=event.target.closest('.save')?.closest<HTMLElement>('[data-entry]');
      if(!entry)return;
      try{toggle(entry.dataset.entry!);find('[data-save-error]').hidden=true}
      catch{find('[data-save-error]').hidden=false}
    });
    for(const event of ['storage','pageshow',FAVORITES_EVENT])window.addEventListener(event,refresh);
    refresh();
  }
  update();
  root.dataset.ready='';
}
