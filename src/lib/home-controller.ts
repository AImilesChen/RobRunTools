import {saleEstimate,combatEstimate,packInventory} from './tool-engine.mjs';
import {workspaceUrl} from './workspace-state.mjs';
import {cleanPlanRows} from './dashboard-model.mjs';
import {cleanTimers,SERVER_STORE,stateId,timerState,duration} from './server-timer.mjs';
import {dailySummary,emptyDaily,utcDate} from './daily-model.mjs';

const root=document.querySelector<HTMLElement>('[data-home]');
if(root){
 const q=<T extends HTMLElement=HTMLElement>(selector:string)=>root.querySelector<T>(selector)!;
 const all=<T extends HTMLElement=HTMLElement>(selector:string)=>[...root.querySelectorAll<T>(selector)];
 const text=(selector:string,value:string)=>{q(selector).textContent=value;};
 const data=JSON.parse(document.querySelector('#home-data')!.textContent!);
 const byId=new Map<string,any>(data.items.map((i:any)=>[i.id,i]));
 const money=(n:number)=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0}).format(n);
 const stamp=(at:number)=>new Date(at).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'});
 const read=(key:string,fallback:any)=>{const raw=localStorage.getItem(key);if(raw&&raw.length>250000)throw Error('Stored record is too large.');return raw===null?fallback:JSON.parse(raw);};
 const api=async(path:string)=>{const r=await fetch('/api/servers/'+path,{headers:{Accept:'application/json'},signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error('The source could not be reached.');return r.json();};
 // Keep the number tied to a real observation, including when a refresh fails.
 let playerBusy=false,lastPlayers:any=null;
 const validPlayers=(p:any)=>p&&Number.isInteger(p.players)&&p.players>=0&&Number.isFinite(p.checkedAt)&&p.checkedAt<=Date.now()+60000&&p.checkedAt>Date.now()-15*60000&&['Steam Web API','Steam via ROB RUN Status'].includes(p.source);
 const drawPlayers=(stale=false)=>{
  text('[data-home-players]',lastPlayers.players.toLocaleString('en-US'));
  text('[data-home-player-time]',`${stale?'Last known · ':''}Checked ${stamp(lastPlayers.checkedAt)} · worldwide`);
  const a=q<HTMLAnchorElement>('[data-home-player-source]');a.textContent=lastPlayers.source+' ↗';a.href=lastPlayers.source==='Steam Web API'?'https://store.steampowered.com/app/4262460/ROB_RUN/':'https://robrunstatus.com/data';
 };
 async function refreshPlayers(){
  if(playerBusy)return;playerBusy=true;q<HTMLButtonElement>('[data-home-player-retry]').disabled=true;
  try{const p=await api('overview');if(!validPlayers(p))throw Error('Player observation is unavailable.');lastPlayers=p;drawPlayers();q('[data-home-player-retry]').hidden=true;try{sessionStorage.setItem('rr_home_steam_v1',JSON.stringify(p));}catch{}}
  catch{if(lastPlayers)drawPlayers(true);else{text('[data-home-players]','Unavailable');text('[data-home-player-time]','Steam could not be checked. Try again.');}q('[data-home-player-retry]').hidden=false;}
  finally{playerBusy=false;q<HTMLButtonElement>('[data-home-player-retry]').disabled=false;}
 }
 try{const p=JSON.parse(sessionStorage.getItem('rr_home_steam_v1')||'null');if(validPlayers(p)){lastPlayers=p;drawPlayers();}}catch{}
 q('[data-home-player-retry]').addEventListener('click',()=>void refreshPlayers());void refreshPlayers();
 setInterval(()=>{if(!document.hidden)void refreshPlayers();},300000);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&(!lastPlayers||Date.now()-lastPlayers.checkedAt>300000))void refreshPlayers();});

 let selectedState:any=null,lookupSequence=0;
 const stateResult=q('[data-home-state-result]'),stateMessage=q('[data-home-state-message]');
 function showState(row:any){selectedState=row;stateResult.hidden=false;text('[data-home-state-name]',row.serverId||row.name);text('[data-home-state-time]',`${row.periodDays===7?'Estimated Federal Raid':'Calculated reset'}: ${stamp(row.wipeAt)} · ${timerState(row).reached?'estimated time reached':duration(timerState(row).remaining)+' remaining'}`);q<HTMLButtonElement>('[data-home-save-state]').disabled=false;q<HTMLAnchorElement>('[data-home-state-result] a').href=row.serverId?'/servers/?state='+encodeURIComponent(row.serverId):'/servers/?timer='+encodeURIComponent(row.id);}
 function readTimers(){const raw=read(SERVER_STORE,[]);const cleaned=cleanTimers(raw);if(!Array.isArray(raw)||cleaned.length!==raw.length)throw Error('Saved timers could not be read. Open Servers to review them.');return cleaned;}
 try{const rows=readTimers(),main=localStorage.getItem('rr_wipe_main'),saved=rows.find((r:any)=>r.id===main);if(saved){q<HTMLInputElement>('#home-state').value=saved.serverId||'';showState(saved);q<HTMLButtonElement>('[data-home-save-state]').disabled=true;stateMessage.textContent='Your saved timer · estimate from its recorded opening time.';}}catch{stateMessage.textContent='Saved timers could not be read. Your data has not been changed.';}
 q('[data-home-state-form]').addEventListener('submit',async e=>{
  e.preventDefault();const id=stateId(q<HTMLInputElement>('#home-state').value);const seq=++lookupSequence;stateResult.hidden=true;selectedState=null;
  if(!id){stateMessage.textContent='Enter an EU or US State ID, such as EU-0 6288.';return;}
  const button=q<HTMLButtonElement>('[data-home-state-form] button');button.disabled=true;stateMessage.textContent='Looking up '+id+'…';
  try{const result=await api('lookup?id='+encodeURIComponent(id));if(seq!==lookupSequence)return;
   if(!result.known){stateMessage.textContent='No public record for '+id+'. Use your in-game Lifetime on the Servers page.';return;}
   const row=result.row,cleaned=cleanTimers([{...row,version:2,id:'home-check',name:id}]);if(cleaned.length!==1||cleaned[0].serverId!==id)throw Error('Invalid server record.');
   showState(cleaned[0]);stateMessage.textContent='Observed by ROB RUN Status · checked '+stamp(row.checkedAt)+'. Verify Lifetime in game.';
  }catch{if(seq===lookupSequence)stateMessage.textContent='The lookup is unavailable. Use the manual timer on the Servers page.';}finally{if(seq===lookupSequence)button.disabled=false;}
 });
 q('#home-state').addEventListener('input',()=>{lookupSequence++;selectedState=null;stateResult.hidden=true;q<HTMLButtonElement>('[data-home-state-form] button').disabled=false;});
 q('[data-home-save-state]').addEventListener('click',()=>{
  if(!selectedState)return;
  try{const rows=readTimers(),existing=rows.find((r:any)=>r.serverId===selectedState.serverId);if(!existing&&rows.length>=60)throw Error('You have 60 saved timers. Manage them on the Servers page.');const id=existing?.id||'home-'+Date.now().toString(36),row={...selectedState,id,name:existing?.name||selectedState.serverId};localStorage.setItem(SERVER_STORE,JSON.stringify([...rows.filter((r:any)=>r.id!==id),row]));localStorage.setItem('rr_wipe_main',id);stateMessage.textContent='Saved in this browser. Open the full timer for calendar reminders.';q<HTMLButtonElement>('[data-home-save-state]').disabled=true;}
  catch(e){stateMessage.textContent=e instanceof Error?e.message:'Browser storage is unavailable.';}
 });

 all<HTMLButtonElement>('[data-home-map]').forEach(button=>button.addEventListener('click',()=>{
  const city=button.dataset.homeMap==='city',path=city?'/map/':'/map/world/';
  all('[data-home-map]').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
  all('[data-home-map-image]').forEach(i=>i.hidden=i.dataset.homeMapImage!==(city?'city':'world'));
  for(const selector of ['[data-home-map-link]','[data-home-map-cta]'])q<HTMLAnchorElement>(selector).href=path;
  q('[data-home-map-link]').setAttribute('aria-label',city?'Open the interactive Looty Bay city map':'Open the interactive world map');
  text('[data-home-map-mode]',city?'2D city reference':'2D overview');
  text('[data-home-map-caption]',city?'Find city buildings and recorded points. Open the map for filters, notes and 3D.':'Explore world regions and find Looty Bay. World is a 2D overview.');
 }));

 let kind='sale';const qty=q<HTMLInputElement>('#home-quantity'),level=q<HTMLSelectElement>('[data-home-level]');
 const validQuantity=()=>Number.isInteger(Number(qty.value))&&Number(qty.value)>=1&&Number(qty.value)<=100;
 const breakdown=(rows:[string,string][])=>{const dl=q('[data-home-tool-breakdown]');dl.replaceChildren();for(const [label,value] of rows){const div=document.createElement('div'),dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=label;dd.textContent=value;div.append(dt,dd);dl.append(div);}};
 function renderTool(){
  const valid=validQuantity(),open=q<HTMLAnchorElement>('[data-home-tool-open]');qty.setCustomValidity(valid?'':'Enter a whole quantity from 1 to 100.');
  if(!valid){text('[data-home-tool-help]','Enter a whole quantity from 1 to 100.');open.setAttribute('aria-disabled','true');open.removeAttribute('href');text('[data-home-tool-result]','—');return;}
  open.removeAttribute('aria-disabled');const n=Number(qty.value),entries=[{id:'gold_bar_1',qty:n}],gold=byId.get('gold_bar_1'),workbench=q('#home-tool-panel');
  q('[data-home-quantity-controls]').hidden=kind==='weapons';q('[data-home-level-controls]').hidden=kind!=='sale';q('[data-home-combat-controls]').hidden=kind!=='weapons';q('[data-home-bag-controls]').hidden=kind!=='inventory';
  const art=q<HTMLImageElement>('[data-home-tool-art]');art.src=gold.art;art.alt='Gold Bar';text('[data-home-tool-name]','Gold Bar');text('[data-home-tool-item-detail]','Goods · Fence · 2 × 1 cells · stacks to 5');
  const plan:any={version:2,kind,entries,settings:{level:Number(level.value)}};
  if(kind==='sale'||kind==='loot'){
   const result=saleEstimate(entries,byId,Number(level.value),data.levels);workbench.dataset.tone=kind==='sale'?'gold':'cyan';
   text('[data-home-tool-result-label]',kind==='sale'?'Estimated goods income':'Base loot value');text('[data-home-tool-result]',money(kind==='sale'?result.total:result.base));
   breakdown(kind==='sale'?[['Base value',money(result.base)],[`Bonus (Notoriety ${level.value})`,'+ '+money(result.bonus)]]:[['Quantity',String(n)],['Inventory space',result.cells+' cells']]);
   text('[data-home-tool-note]',kind==='sale'?'Example · costs not deducted':'Base references · before Notoriety and selling costs');text('[data-home-tool-help]',kind==='sale'?'Change the quantity or your level to try it.':'Add quantities to check their base value and occupied space.');
   open.textContent=kind==='sale'?'Open sale calculator →':'Open loot calculator →';
  }else if(kind==='weapons'){
   const distance=Number(q<HTMLSelectElement>('[data-home-distance]').value),armor=data.armor.find((a:any)=>a.id===q<HTMLSelectElement>('[data-home-armor]').value),results=data.weapons.map((w:any)=>combatEstimate(w,distance,'body',armor)),winner=results[0].seconds<=results[1].seconds?0:1;
   const weapon=data.weapons[winner];art.src=weapon.art;art.alt=weapon.name;workbench.dataset.tone='coral';text('[data-home-tool-name]',data.weapons.map((w:any)=>w.name).join(' vs '));text('[data-home-tool-item-detail]',`${distance} m · body shots · ${armor.name}`);
   text('[data-home-tool-result-label]',Math.abs(results[0].seconds-results[1].seconds)<1e-9?'Same modelled knock-down time':weapon.name+' knocks down first');text('[data-home-tool-result]',results[winner].seconds.toFixed(2)+' s');breakdown(data.weapons.map((w:any,i:number)=>[w.name,results[i].seconds.toFixed(2)+' s · '+results[i].shots+' shots']));
   text('[data-home-tool-help]','Change distance or armour. Open the comparison for both weapon images and damage curves.');text('[data-home-tool-note]','Modelled time · excludes reaction, aiming and network delay');open.textContent='Compare these weapons →';plan.entries=data.weapons.map((w:any)=>({id:w.id,qty:1}));plan.settings={distance,aim:'body',armor:armor.id,mode:'combat'};
  }else{
   const container=data.containers.find((c:any)=>c.id===q<HTMLSelectElement>('[data-home-container]').value),packed=packInventory(entries,byId,container);workbench.dataset.tone='purple';
   text('[data-home-tool-result-label]','Occupied bag space');text('[data-home-tool-result]',packed.used+' / '+container.width*container.height);breakdown([['Gold bars packed',String(n-packed.left.reduce((s:number,r:any)=>s+r.qty,0))],['Cells free',String(packed.free)],['Left out',String(packed.left.reduce((s:number,r:any)=>s+r.qty,0))]]);
   text('[data-home-tool-help]','Gold bars use a 2 × 1 shape and stack to five. Try changing the quantity or bag.');text('[data-home-tool-note]','Real item shapes · open the planner to arrange the grid');open.textContent='Open bag planner →';plan.settings={container:container.id};plan.placements=packed.placements;
  }
  open.href=workspaceUrl(plan);q<HTMLButtonElement>('[data-home-minus]').disabled=n<=1;q<HTMLButtonElement>('[data-home-plus]').disabled=n>=100;
 }
 const tabs=all<HTMLButtonElement>('[data-home-tool]');
 function chooseTool(button:HTMLButtonElement){kind=button.dataset.homeTool!;tabs.forEach(b=>{b.setAttribute('aria-selected',String(b===button));b.tabIndex=b===button?0:-1;});q('#home-tool-panel').setAttribute('aria-labelledby',button.id);if(!validQuantity())qty.value='1';renderTool();}
 tabs.forEach((b,i)=>{b.addEventListener('click',()=>chooseTool(b));b.addEventListener('keydown',e=>{const offset=e.key==='ArrowRight'?1:e.key==='ArrowLeft'?-1:0;const index=e.key==='Home'?0:e.key==='End'?tabs.length-1:offset?(i+offset+tabs.length)%tabs.length:-1;if(index>=0){e.preventDefault();chooseTool(tabs[index]);tabs[index].focus();}});});
 qty.addEventListener('input',renderTool);[level,q('[data-home-distance]'),q('[data-home-armor]'),q('[data-home-container]')].forEach(el=>el.addEventListener('change',renderTool));
 q('[data-home-plus]').addEventListener('click',()=>{qty.value=String(Math.min(100,(validQuantity()?Number(qty.value):0)+1));renderTool();});q('[data-home-minus]').addEventListener('click',()=>{qty.value=String(Math.max(1,(validQuantity()?Number(qty.value):2)-1));renderTool();});renderTool();

 all<HTMLButtonElement>('[data-home-rank]').forEach(button=>button.addEventListener('click',()=>{
  const cell=button.dataset.homeRank==='cell';all('[data-home-rank]').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
  const score=(i:any)=>cell?i.sellBase/(i.width*i.height):i.sellBase;
  [...data.items].sort((a,b)=>score(b)-score(a)||a.name.localeCompare(b.name)).forEach((i:any)=>{const card=q(`[data-home-value="${i.id}"]`);card.querySelector('[data-home-value-number]')!.textContent=money(score(i));card.querySelector('[data-home-value-label]')!.textContent=cell?'Per cell · one unstacked item':`Base sale value · ${i.width*i.height} cells`;q('[data-home-values]').append(card);});
  text('[data-home-rank-note]',cell?'Featured items sorted by base value per occupied cell, using one unstacked item.':'Featured items sorted by base sale value per item, before Notoriety.');
 }));
 function refreshLocal(){
  try{const pc=data.planContext,ctx={...pc,items:new Map(pc.items.map((i:any)=>[i.id,i])),weapons:new Map(pc.weapons.map((i:any)=>[i.id,i]))};let failed=false;
   const plans=['loot','sale','inventory','weapons'].flatMap(kind=>{try{return cleanPlanRows(read('rr_tools_v2_'+kind,[]),kind,ctx);}catch{failed=true;return [];}}).sort((a:any,b:any)=>b.updated-a.updated);
   const a=q<HTMLAnchorElement>('[data-home-plan-link]');if(plans.length){const p=plans[0];text('[data-home-plan]',p.name+' · saved '+stamp(p.updated)+(failed?' · some other records could not be read':''));a.textContent='Continue your plan →';a.href=workspaceUrl(p.plan)+'&saved='+encodeURIComponent(p.id);}else{text('[data-home-plan]',failed?'Some saved plans could not be read. Review your dashboard.':'No saved plan yet. Build one for your next run.');a.textContent=failed?'Review saved records →':'Create your first plan →';a.href=failed?'/dashboard/':'/tools/inventory/';}
  }catch{text('[data-home-plan]','Browser storage is unavailable. You can still create a plan.');}
  try{const record=read('rr_daily',emptyDaily()),today=utcDate(),summary=dailySummary(record,today);text('[data-home-daily]',summary.completedDates.includes(today)?`Today completed · ${summary.streak} day streak. Try the other challenge or review your result.`:`Guess the loot in six tries.${summary.streak?' '+summary.streak+' day streak.':' New puzzles at 00:00 UTC.'}`);}catch{text('[data-home-daily]','Daily records could not be read. Open Daily to review them.');}
 }
 refreshLocal();window.addEventListener('storage',refreshLocal);window.addEventListener('pageshow',refreshLocal);
}
