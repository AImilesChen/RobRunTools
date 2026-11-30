export function mountSiteMenu() {
  const dialog=document.querySelector<HTMLDialogElement>('#site-menu');
  const trigger=document.querySelector<HTMLButtonElement>('#menu-trigger');
  if(!dialog||!trigger||dialog.dataset.mounted)return;
  dialog.dataset.mounted='true';
  const links=[...dialog.querySelectorAll<HTMLAnchorElement>('[data-menu-section]')];
  const scenes=[...dialog.querySelectorAll<HTMLImageElement>('[data-menu-scene]')];
  const preview=dialog.querySelector<HTMLElement>('.menu-preview')!;
  const title=dialog.querySelector<HTMLElement>('[data-preview-title]')!;
  const detail=dialog.querySelector<HTMLElement>('[data-preview-detail]')!;
  const tag=dialog.querySelector<HTMLElement>('[data-preview-tag]')!;
  const number=dialog.querySelector<HTMLElement>('[data-preview-number]')!;
  const action=dialog.querySelector<HTMLAnchorElement>('[data-preview-link]')!;
  const status=dialog.querySelector<HTMLElement>('[data-menu-status]')!;
  const motion=dialog.querySelector<HTMLButtonElement>('[data-menu-motion]')!;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const connection=(navigator as Navigator&{connection?:EventTarget&{saveData?:boolean}}).connection;
  let paused=false,revision=0,selected='',current:HTMLImageElement|undefined;
  const loads=new WeakMap<HTMLImageElement,Promise<boolean>>();

  function updateMotion() {
    const limited=reduced.matches||connection?.saveData;
    dialog!.dataset.motion=limited?'off':paused?'paused':'on';
    motion.disabled=Boolean(limited);
    motion.textContent=limited?'Motion reduced':paused?'Play motion':'Pause motion';
    motion.setAttribute('aria-pressed',String(Boolean(paused)));
  }
  // Do not request scene files until the menu is opened. Each file loads once.
  function loadScene(image:HTMLImageElement) {
    const existing=loads.get(image);if(existing)return existing;
    const pending=(async()=>{
      image.src=image.dataset.src!;
      try{await image.decode();return true;}
      catch{
        image.src=dialog!.dataset.fallback!;image.dataset.fallback='true';
        try{await image.decode();return true;}catch{return false;}
      }
    })();
    loads.set(image,pending);return pending;
  }
  async function select(link:HTMLAnchorElement) {
    if(!dialog!.open)return;
    const id=link.dataset.menuSection!;
    if(selected===id)return;
    selected=id;const request=++revision;
    for(const item of links)item.classList.toggle('is-previewed',item===link);
    title.textContent=link.dataset.section!;detail.textContent=link.dataset.detail!;
    tag.textContent=link.dataset.tag!;number.textContent=link.dataset.number!;
    action.href=link.href;
    action.replaceChildren(document.createTextNode(`Open ${link.dataset.section}`));
    const arrow=document.createElement('span');arrow.setAttribute('aria-hidden','true');arrow.textContent='↗';action.append(arrow);
    preview.dataset.tone=link.dataset.tone!;
    const scene=scenes.find(image=>image.dataset.menuScene===id)!;
    preview.setAttribute('aria-busy','true');status.textContent='';
    const ready=await loadScene(scene);
    // A slow previous image must not overwrite a newer selection or a closed menu.
    if(!dialog!.open||request!==revision)return;
    preview.removeAttribute('aria-busy');
    if(!ready){status.textContent='Scene could not load. The section links are still available.';return;}
    if(current!==scene){
      current?.classList.remove('is-active');
      scene.classList.add('is-active');current=scene;
    }
    preview.dataset.fit=scene.classList.contains('menu-scene-contain')&&!scene.dataset.fallback?'contain':'cover';
    if(scene.dataset.fallback)status.textContent='Showing a general game scene. Open the section to continue.';
  }
  trigger.addEventListener('click',()=>{
    if(dialog.open)return;
    dialog.showModal();trigger.setAttribute('aria-expanded','true');
    motion.hidden=false;updateMotion();selected='';
    const initial=links.find(link=>link.getAttribute('aria-current')==='page')||links[0];
    void select(initial);initial.focus({preventScroll:true});initial.scrollIntoView({block:'nearest'});
  });
  dialog.addEventListener('close',()=>{
    ++revision;selected='';preview.removeAttribute('aria-busy');
    trigger.setAttribute('aria-expanded','false');trigger.focus({preventScroll:true});
  });
  dialog.addEventListener('click',event=>{
    if(event.target!==dialog)return;
    const bounds=dialog.getBoundingClientRect();
    if(event.clientX<bounds.left||event.clientX>bounds.right||event.clientY<bounds.top||event.clientY>bounds.bottom)dialog.close();
  });
  for(const link of links){
    link.addEventListener('pointerenter',event=>{if(event.pointerType!=='touch')void select(link);});
    link.addEventListener('focus',()=>{void select(link);});
  }
  dialog.addEventListener('keydown',event=>{
    const index=links.indexOf(document.activeElement as HTMLAnchorElement);
    if(index<0)return;
    let next:number|undefined;
    if(event.key==='ArrowDown')next=(index+1)%links.length;
    if(event.key==='ArrowUp')next=(index-1+links.length)%links.length;
    if(event.key==='Home')next=0;
    if(event.key==='End')next=links.length-1;
    if(next!==undefined){event.preventDefault();links[next].focus();}
  });
  motion.addEventListener('click',()=>{paused=!paused;updateMotion();});
  reduced.addEventListener('change',updateMotion);connection?.addEventListener('change',updateMotion);
}
