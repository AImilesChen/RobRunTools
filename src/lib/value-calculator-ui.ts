import {toolItems,toolData,itemById,itemAliases} from './tool-data';
import {saleEstimate,normalizeEntries,validQty} from './tool-engine.mjs';
import {setupCatalog} from './tool-catalog-ui';
import {setupPlans,initialEntries,listUrl,money,node,itemImage,syncToolLinks} from './workspace-ui';

const root=document.querySelector<HTMLElement>('[data-value-workspace]')!;
const kind=root.dataset.kind!,sale=kind==='sale',list=root.querySelector<HTMLElement>('[data-selected]')!,level=root.querySelector<HTMLSelectElement>('[data-level]'),notice=root.querySelector<HTMLElement>('[data-workspace-message]')!;
let entries:{id:string;qty:number}[]=[];
try{entries=initialEntries(itemById,itemAliases);}catch(e){notice.textContent=(e as Error).message;}
const estimate=()=>saleEstimate(entries,itemById,level?Number(level.value):1,toolData.levels);
const set=(selector:string,text:string)=>{const el=root.querySelector(selector);if(el)el.textContent=text;};

function render(keepRows=false){
 syncToolLinks(entries,itemById);const result=estimate(),rate=toolData.levels.find(l=>l.level===Number(level?.value||1))!;
 root.querySelector<HTMLElement>('[data-empty]')!.hidden=entries.length>0;
 root.querySelector<HTMLButtonElement>('[data-clear]')!.disabled=!entries.length;
 if(!keepRows){
  list.replaceChildren();
  for(const channel of sale?['goods','cargo','cash']:['all']){
   const lines=channel==='all'?result.lines:result.lines.filter((l:any)=>l.item.channel===channel);
   if(!lines.length)continue;
   if(sale){const heading=node('li','value-group-heading');heading.append(node('h3','',channel==='goods'?'Goods · Fence':channel==='cargo'?'Cargo · Smuggler':'Cash · Face value'),node('span','',channel==='cash'?'No bonus':`Bonus +${Math.round((rate[channel as 'goods'|'cargo']||0)*100)}%`));heading.dataset.group=channel;list.append(heading);}
   const head=node('li','value-list-columns');for(const text of sale?['Item','Quantity','Base / bonus','Income','']:['Item','Base price','Quantity','Cells','Total',''])head.append(node('span','',text));head.setAttribute('aria-hidden','true');list.append(head);
   for(const line of lines){
    const row=node('li','value-line');row.dataset.rowId=line.id;
    const info=node('div','value-line-item'),img=itemImage(line.item);if(img)info.append(img);
    const name=line.item.url?node('a','',line.item.name):node('strong','',line.item.name);if(name instanceof HTMLAnchorElement)name.href=line.item.url;info.append(name);
    const base=node('div','line-base'),price=node('span','',money(line.item.sellBase));
    if(sale){base.append(node('span','line-base-value'),node('small','line-bonus'));}else base.append(price);
    const quantity=node('div','tool-quantity'),minus=node('button','tool-button','−'),plus=node('button','tool-button','+'),input=node('input');
    minus.type=plus.type='button';minus.setAttribute('aria-label',`Decrease ${line.item.name}`);plus.setAttribute('aria-label',`Increase ${line.item.name}`);
    input.type='number';input.min='1';input.max='1000000';input.step='1';input.value=String(line.qty);input.setAttribute('aria-label',`Quantity for ${line.item.name}`);
    const change=(qty:number)=>{if(!validQty(qty)){notice.textContent='Enter a whole quantity from 1 to 1,000,000.';return;}entries=entries.map(e=>e.id===line.id?{...e,qty}:e);input.value=String(qty);notice.textContent='';render(true);};
    input.addEventListener('input',()=>change(input.valueAsNumber));input.addEventListener('change',()=>{if(!validQty(input.valueAsNumber))input.value=String(entries.find(e=>e.id===line.id)!.qty);});
    minus.addEventListener('click',()=>change(entries.find(e=>e.id===line.id)!.qty-1));plus.addEventListener('click',()=>change(entries.find(e=>e.id===line.id)!.qty+1));quantity.append(minus,input,plus);
    const total=node('strong','line-total'),cells=node('span','line-cells'),remove=node('button','tool-button line-remove','×');remove.type='button';remove.setAttribute('aria-label',`Remove ${line.item.name}`);remove.addEventListener('click',()=>{entries=entries.filter(e=>e.id!==line.id);render();});
    if(sale)row.append(info,quantity,base,total,remove);else row.append(info,base,quantity,cells,total,remove);list.append(row);
   }
   if(sale){const subtotal=node('li','value-group-total');subtotal.dataset.subtotal=channel;subtotal.append(node('span','',channel==='cash'?'Cash total':'Buyer subtotal'),node('strong'));list.append(subtotal);}
  }
 }
 for(const line of result.lines){const row=list.querySelector<HTMLElement>(`[data-row-id="${line.id}"]`)!;row.querySelector('.line-total')!.textContent=line.total===null?'Excluded · no price':money(line.total);const cells=row.querySelector('.line-cells');if(cells)cells.textContent=line.item.channel==='cargo'?'Cargo':line.item.width&&line.item.height?String(line.cells):'Unknown';const base=row.querySelector('.line-base-value');if(base)base.textContent=money(line.base);const bonus=row.querySelector('.line-bonus');if(bonus)bonus.textContent=line.bonus===null?'No price':'+'+money(line.bonus);const buttons=row.querySelectorAll<HTMLButtonElement>('.tool-quantity button');buttons[0].disabled=line.qty<=1;buttons[1].disabled=line.qty>=1000000;}
 for(const channel of ['goods','cargo','cash'] as const){const subtotal=list.querySelector(`[data-subtotal="${channel}"] strong`);if(subtotal)subtotal.textContent=money(result.channels[channel].total);const heading=list.querySelector(`[data-group="${channel}"] span`);if(heading)heading.textContent=channel==='cash'?'No bonus':`Bonus +${Math.round((rate[channel]||0)*100)}%`;}
 set('[data-total]',money(result.total));document.querySelector('[data-mobile-total]')!.textContent=money(result.total);
 set('[data-base]',money(result.base));set('[data-bonus]','+'+money(result.bonus));set('[data-cells]',result.cells+' cells');
 for(const channel of ['goods','cargo','cash'] as const)set(`[data-${channel}]`,money(result.channels[channel].total));
 set('[data-coverage]',result.unknown?`${result.unknown} units excluded: no usable sale price.`:entries.length?`${entries.length} item types${sale?' · income before costs':` · ${result.cells} personal cells`}`:'Add items to see your total.');
 set('[data-level-rates]',`Goods +${Math.round(rate.goods*100)}% · Cargo +${Math.round(rate.cargo*100)}%`);
 root.querySelectorAll<HTMLButtonElement>('[data-notoriety]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.notoriety===level?.value)));
 if(sale){
  const priced=result.lines.some((line:{total:number|null})=>line.total!==null);
  root.querySelector<HTMLElement>('[data-sale-example]')!.hidden=priced;
  root.querySelector<HTMLElement>('[data-sale-summary]')!.hidden=!priced;
  if(priced){
   const gain=saleEstimate(entries,itemById,5,toolData.levels).total-result.total;
   const next=gain>0?`Level 5 would pay ${money(gain)} more for this haul.`
    : rate.level===5?`Your bonus over Level 1 is ${money(result.bonus)}.`:'A higher level would pay the same amount for this haul.';
   set('[data-sale-summary]',`At Level ${rate.level} you receive ${money(result.total)} before costs. ${next}`);
  }
  set('[data-comparison-label]',priced?'Your sale list':'Example · 1 Gold Bar + 1 Bank Money Bag');
  set('[data-comparison-note]',result.unknown
   ? (priced?'Unpriced items are excluded at every level.':'No priced items in your list. Showing the example below.')
   : priced?'Cash is included once in each total and earns no bonus. Costs are not deducted.':'Add priced items above to replace this example with your own haul.');
  root.querySelectorAll<HTMLElement>('[data-rate-row]').forEach(row=>{
   const n=Number(row.dataset.rateRow);
   const active=n===rate.level;
   row.classList.toggle('current',active);
   row.querySelector('button')!.setAttribute('aria-pressed',String(active));
   const comparison=priced?(active?result:saleEstimate(entries,itemById,n,toolData.levels)):null;
   for(const field of ['goods','cargo','total'] as const){
    const cell=row.querySelector<HTMLElement>(`[data-compare="${field}"]`)!;
    cell.textContent=comparison?money(field==='total'?comparison.total:comparison.channels[field].total):cell.dataset.example!;
   }
  });
 }
 root.querySelector<HTMLAnchorElement>('[data-pack]')!.href=listUrl('/tools/inventory/',entries);
 root.querySelector<HTMLAnchorElement>('[data-other-mode]')!.href=listUrl(sale?'/tools/loot-calculator/':'/tools/sale-calculator/',entries);
}
setupCatalog(toolItems,(id,qty)=>{entries=normalizeEntries([...entries,{id,qty}],itemById);render();});
root.querySelector('[data-clear]')!.addEventListener('click',()=>{entries=[];notice.textContent='List cleared.';render();});
root.querySelector('[data-example]')!.addEventListener('click',()=>{entries=sale?[{id:'gold_bar_1',qty:5},{id:'action_camera_1_cumulative',qty:2},{id:'bank_cash_bag',qty:1},{id:'cash_1',qty:25000}]:[{id:'gold_bar_1',qty:5},{id:'action_camera_1_cumulative',qty:2},{id:'cash_1',qty:25000},{id:'cb45_m1',qty:1},{id:'antique_4',qty:1}];if(level)level.value='5';notice.textContent='Example plan loaded. Change these items to match your run.';render();});
root.querySelectorAll<HTMLButtonElement>('[data-notoriety]').forEach(b=>b.addEventListener('click',()=>{level!.value=b.dataset.notoriety!;render(true);}));
root.querySelectorAll<HTMLButtonElement>('[data-rate-row] button').forEach(button=>button.addEventListener('click',()=>{
 level!.value=button.value;
 render(true);
}));
level?.addEventListener('change',()=>render(true));render();
setupPlans(kind,itemById,()=>({version:2,kind,entries,settings:{level:Number(level?.value||1)}}),p=>{notice.textContent='';entries=p.entries;if(level)level.value=String(p.settings.level);render();},s=>{const value=Number(s.level??1);if(!Number.isInteger(value)||value<1||value>5)throw new Error('Invalid Notoriety level.');return {level:value};},()=>{const r=estimate();return `${sale?'Sale income':'Base loot value'}: ${money(r.total)}\n${entries.map(e=>`${e.qty} × ${itemById.get(e.id)!.name}`).join('\n')}\nNotoriety ${level?.value||1}. Costs not deducted.`;},itemAliases);
