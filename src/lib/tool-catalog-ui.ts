import {node,itemImage,money} from './workspace-ui';
import {validQty} from './tool-engine.mjs';
export const rarityColor=(rarity:string)=>({common:'#92989b',uncommon:'#57c68a',epic:'#a88adc',legendary:'#f2c64a',exotic:'#e91e76'}[rarity]||'#92989b');
export function setupCatalog(items:any[],onAdd:(id:string,qty:number)=>void){
 const root=document.querySelector<HTMLElement>('[data-tool-catalog]')!,grid=root.querySelector<HTMLElement>('[data-catalog-grid]')!,search=root.querySelector<HTMLInputElement>('[data-catalog-search]')!,category=root.querySelector<HTMLSelectElement>('[data-category]')!,rarity=root.querySelector<HTMLSelectElement>('[data-rarity]')!,qty=root.querySelector<HTMLInputElement>('[data-add-qty]')!,more=root.querySelector<HTMLButtonElement>('[data-more]')!,feedback=root.querySelector<HTMLElement>('[data-catalog-feedback]')!;
 const inventory=root.dataset.inventoryOnly==='true';const choices=items.filter(i=>i.available!==false&&(inventory?i.channel!=='cargo'&&i.width&&i.height:i.sellable));
 const popular=['gold_bar_1','action_camera_1_cumulative','cash_1','jewelry_1','cb45_m1','rc556_m1','antique_4','bank_cash_bag','bush_growing_1'];
 choices.sort((a,b)=>{const ia=popular.indexOf(a.sourceId),ib=popular.indexOf(b.sourceId);return (ia<0?999:ia)-(ib<0?999:ib)||a.name.localeCompare(b.name);});
 const categories=[...new Set(choices.map(i=>i.category))].sort();for(const c of categories)category.add(new Option(c.replace(/([a-z])([A-Z])/g,'$1 $2'),c));
 let limit=matchMedia('(max-width:760px)').matches?6:12;
 function render(){const q=search.value.trim().toLowerCase(),matches=choices.filter(i=>(!q||(i.name+' '+i.sourceId).toLowerCase().includes(q))&&(!category.value||category.value===i.category)&&(!rarity.value||rarity.value===i.rarity));grid.replaceChildren();root.querySelector('[data-catalog-count]')!.textContent=String(matches.length);
  for(const item of matches.slice(0,limit)){const card=node('button','tool-item-card');card.type='button';card.style.setProperty('--rarity',rarityColor(item.rarity));card.setAttribute('aria-label',`Add ${item.name} (${item.rarity})`);const img=itemImage(item);if(img)card.append(img);card.append(node('strong','',item.name),node('small','',money(item.sellBase)),node('span','tool-item-meta',item.channel==='cargo'?'Cargo':`${item.width} × ${item.height} · ${item.rarity}`));card.addEventListener('click',()=>{try{if(!validQty(qty.valueAsNumber))throw new Error('Enter a whole quantity from 1 to 1,000,000.');onAdd(item.id,qty.valueAsNumber);feedback.textContent=`Added ${qty.value} × ${item.name}.`;}catch(e){feedback.textContent=(e as Error).message;}});grid.append(card);}
  if(!matches.length)grid.append(node('p','tool-muted','No matching items. Try a shorter name or clear the filters.'));root.querySelector('[data-shown]')!.textContent=`${Math.min(limit,matches.length)} of ${matches.length}`;more.hidden=matches.length<=limit;
 }
 const filter=()=>{limit=matchMedia('(max-width:760px)').matches?6:12;render();};search.addEventListener('input',filter);category.addEventListener('change',filter);rarity.addEventListener('change',filter);more.addEventListener('click',()=>{limit+=12;render();});render();
}
