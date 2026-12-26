import {useEffect,useRef,useState} from 'react';
import {Amount,Panel,Pic,Row,Tile,money,time,reactorArt,source} from './ProductionControls';
import CraftWorkspace, {type ResearchRecord} from './CraftWorkspace';
import {bench,grow,rawCargo,labels,modes,recipes,examplePlan,newTable,grades,modules,storageKey,readPlan,setTarget,facilities,productionModeFor,tableTotals,labTotals} from '../lib/production';
import {packingRecipes,shoppingList,type Prices} from '../lib/production';
import type {Plan,Mode,Table} from '../lib/production';
import {createShipmentModel,shipmentClosure,readShipmentPlan,shipmentStorageKey} from '../lib/shipment-model.mjs';


const research=(id:string)=>'/research/?unlock='+encodeURIComponent(id);
export default function ProductionPlanner({researchRecords,prices}:{researchRecords:ResearchRecord[];prices:Prices}){
 const [p,setPlan]=useState<Plan>(examplePlan);
 const [table,setTable]=useState(0),[brush,setBrush]=useState(1);
 const [message,setMessage]=useState(''),[copyText,setCopyText]=useState(''),[saved,setSaved]=useState(false),[dirty,setDirty]=useState(false);
 const [imported,setImported]=useState('');
 const skipBackup=useRef(false), ready=useRef(false);
 const temporaryExample=useRef(false);
 const snapshot=useRef<Plan|null>(null);
 const yieldInput=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  let initial=examplePlan();
  try{const raw=localStorage.getItem(storageKey);if(raw){
   initial=readPlan(raw);snapshot.current=initial;setSaved(true);
   const draft=localStorage.getItem(storageKey+'_draft');
   if(draft){initial=readPlan(draft);setDirty(true)}
  }}
  catch{setMessage('Stored plan could not be read. Saving will keep a backup of the previous record.');skipBackup.current=true}
  const url=new URLSearchParams(location.search);
  if(url.get('example')==='first-batch'){
   temporaryExample.current=true;
   setPlan({...examplePlan(),target:1,targets:[{id:'premium',qty:1}],owned:0,price:null});
   setDirty(true);ready.current=true;return;
  }
  const mode=url.get('mode') as Mode;
  if(modes.includes(mode))initial={...initial,mode};
  const r=recipes.find(x=>x.id===url.get('recipe'));if(r)initial={...initial,recipe:r.id,mode:'craft'};
  const id=url.get('target')||'';
  const destination=productionModeFor(id);
  const direct=recipes.find(x=>x.id===url.get('recipe')||x.output===id);
  if(destination||direct){
   const selected=direct?.id??(facilities.some(f=>f.id===id)||packingRecipes.some(r=>r.id===id)?id:'');
   const personal=snapshot.current!==null;
   if(!personal){initial={...initial,targets:[],researched:[],ownedFacilities:[],owned:0,price:null}}
   if(selected){
    const qty=initial.targets.find(t=>t.id===selected)?.qty??1;
    initial={...initial,selected,target:qty,recipe:direct?.id??initial.recipe,targets:setTarget(initial.targets,selected,qty)};
   }
   if(destination==='farm' && /^bush_drugs_[123]$/.test(id)){
    const grade=Number(id.slice(-1));
    setBrush(grade);
    if(!personal){
     const single=newTable();
     single.slots[0]=grade;
     initial={...initial,tables:[single]};
    }
    setMessage(personal?grades[grade]+' selected. Choose a slot to apply it to your plan.':'Showing one '+grades[grade]+' slot. Adjust the table to match your grow room.');
   }
   if(destination==='lab'&&/_[123]$/.test(id)){
    const tier=Number(id.slice(-1));
    if(id.startsWith('cargo_production_workbench_'))initial={...initial,reactor:tier};
    if(id.startsWith('cargo_charge_workbench_lab_freezer_'))initial={...initial,freezer:tier};
   }
   initial={...initial,mode:destination??'craft'};
   if(url.get('from')==='research'&&destination){
    setImported(id);
    let flags=initial.researched.filter(value=>value!==id);
    try{
     const tree=readShipmentPlan(localStorage.getItem(shipmentStorageKey),createShipmentModel(researchRecords));
     flags=[...new Set([...flags,...tree.draft.unlocked.filter(value=>value!==id)])];
    }catch{ /* The imported target is usable without a saved research plan. */ }
    initial={...initial,researched:url.get('unlocked')==='1'?[...flags,id]:flags};
   }
   if(url.get('from')==='base' && facilities.some(f=>f.id===id)){
    const tree=createShipmentModel(researchRecords);
    const ids=Array.from(shipmentClosure([id],tree)) as string[];
    const flags=new Set(initial.researched);
    for(const entry of ids){
     const value=url.get(entry===id?'unlocked':'prerequisites');
     if(value==='1')flags.add(entry);
     if(value==='0')flags.delete(entry);
    }
    const owned=new Set(initial.ownedFacilities);
    if(url.get('owned')==='1')owned.add(id);
    if(url.get('owned')==='0')owned.delete(id);
    initial={...initial,researched:[...flags],ownedFacilities:[...owned]};
   }
   setDirty(true);
  }
  setPlan(initial);ready.current=true;
 },[]);
 useEffect(()=>{
  if(!ready.current||!saved||!dirty||skipBackup.current||temporaryExample.current)return;
  try{localStorage.setItem(storageKey+'_draft',JSON.stringify(p))}
  catch{setMessage('Draft could not be saved. Copy your plan before leaving.')}
 },[p,saved,dirty]);
 function restore(){
  if(!snapshot.current)return;
  try {localStorage.removeItem(storageKey+'_draft')} catch {setMessage('Cannot remove the stored draft.');return}
  setPlan(snapshot.current);setTable(0);setDirty(false);setCopyText('');setMessage('Saved version restored.');
 }
 function patch(next:Partial<Plan>){setPlan(old=>({...old,...next}));setDirty(true);setMessage('');setCopyText('')}
 function switchMode(mode:Mode){patch({mode})}
 function clearInputs(){
  if(p.mode==='craft') patch({targets:[],target:1,owned:0,inventory:{},price:null,lanes:1});
  if(p.mode==='farm'){setTable(0);patch({tables:[newTable()],cadence:1})}
  if(p.mode==='lab') patch({reactor:1,freezer:1,loads:1,yield:null,unitPrice:null});
 }
 function save(){
  try{if(skipBackup.current){const raw=localStorage.getItem(storageKey);if(raw)localStorage.setItem(storageKey+'_backup',raw);
    const draft=localStorage.getItem(storageKey+'_draft');if(draft)localStorage.setItem(storageKey+'_draft_backup',draft);
    skipBackup.current=false}
   localStorage.setItem(storageKey,JSON.stringify(p));localStorage.removeItem(storageKey+'_draft');snapshot.current=p;temporaryExample.current=false;setSaved(true);setDirty(false);setMessage('Plan saved on this device.')}
  catch{setMessage('Storage unavailable. Copy your plan to keep it.')}
  if(snapshot.current===p){
   const url=new URL(location.href);
   for(const key of ['mode','target','recipe','from','unlocked','example'])url.searchParams.delete(key);
   if(url.href!==location.href)history.replaceState(history.state,'',url);
  }
 }
 const r=recipes.find(x=>x.id===p.recipe)!, lab=labTotals(p);
 const t=p.tables[table]??p.tables[0], stats=p.tables.map(x=>tableTotals(x,p.cadence)), current=stats[table]??stats[0];
 const total=(key:'count'|'low'|'high'|'lowValue'|'highValue')=>stats.reduce((sum,s)=>sum+s[key],0);
 const hourly=(key:'lowValue'|'highValue')=>stats.some(s=>s.count&&s.interval===null)?null:stats.reduce((sum,s)=>sum+(s.interval?s[key]*60/s.interval:0),0);
 const rateLow=hourly('lowValue'),rateHigh=hourly('highValue');
 function setCurrent(next:Partial<Table>){patch({tables:p.tables.map((v,i)=>i===table?{...v,...next}:v)})}
 const purchases=shoppingList(p,prices);
 const summary=p.mode==='craft'?[
  ...p.targets.map(t=>(recipes.find(r=>r.id===t.id)?.name??packingRecipes.find(r=>r.id===t.id)?.name??facilities.find(f=>f.id===t.id)?.name)+' × '+t.qty),
  ...purchases.map(row=>row.name+': '+row.need+' required, '+row.have+' on hand, '+row.missing+' missing · '+money(row.cost)),
 ].join('\n') :p.mode==='farm'?`Grow Room · ${p.tables.length} tables\n${total('low')}–${total('high')} bags for one harvest on each table. Gross: ${money(total('lowValue'))}–${money(total('highValue'))}.`
 :`Chemical Lab · reactor tier ${p.reactor}\n${p.loads} canisters · reactor time ${time(lab.minutes)}. Observed units: ${lab.units??'Unknown'}. Gross: ${money(lab.gross)}.`;
 async function copy(){try{await navigator.clipboard.writeText(summary);setMessage('Copied to clipboard.')}catch{setCopyText(summary);setMessage('Select and copy the text below.')}}
 const canRestore=saved&&dirty&&!temporaryExample.current;
 const actions=<div className="pr-actions"><button className="pr-primary" onClick={save}>Save plan</button><button className="pr-link" onClick={copy}>{p.mode==='craft'?'Copy materials list':'Copy summary'} ↗</button><button className="pr-link" onClick={clearInputs}>Clear inputs</button>{canRestore&&<button className="pr-link" onClick={restore}>Restore saved version</button>}<small>Saved plans stay on this device.</small></div>;
 const status=temporaryExample.current?'First-batch example':saved?(dirty?'Unsaved changes':'Saved plan'):(dirty?'Current plan':'Example plan');
 return <div className={'pr-app pr-'+p.mode}>
 <div className="pr-toolbar"><div className="pr-modes" aria-label="Production modes" role="group">{modes.map(mode=><button key={mode} aria-pressed={mode===p.mode} onClick={()=>switchMode(mode)}>{labels[mode]}</button>)}</div><small className={temporaryExample.current?'pr-example-status':undefined}>{status} / {labels[p.mode]}{temporaryExample.current&&<> · <a className="pr-inline" href="/production/">Return to regular planner →</a></>}</small></div>
 {p.mode==='craft'&&<CraftWorkspace prices={prices} p={p} patch={patch} records={researchRecords} imported={imported} onSave={save} onCopy={copy} onClear={clearInputs} onRestore={canRestore?restore:undefined}/>}
 {p.mode==='farm'&&<div className="pr-special"><Panel title="Grow room"><div className="pr-fields"><label>Table <select value={table} onChange={e=>setTable(+e.target.value)}>{p.tables.map((_,i)=><option key={i} value={i}>Table {i+1}</option>)}</select></label>
 <button disabled={p.tables.length>=6} onClick={()=>{setTable(p.tables.length);patch({tables:[...p.tables,newTable()]})}}>Add table</button>
 <button disabled={p.tables.length===1} onClick={()=>{patch({tables:p.tables.filter((_,i)=>i!==table)});setTable(0)}}>Remove table</button></div>
 <label>Plant or clear slots <select value={brush} onChange={e=>setBrush(+e.target.value)}>{grades.map((g,i)=><option value={i} key={g}>{g}</option>)}</select></label>
 <div className="pr-slots">{t.slots.map((g,i)=><button key={i} aria-label={'Slot '+(i+1)+': '+grades[g]+'. Set to '+grades[brush]} onClick={()=>setCurrent({slots:t.slots.map((v,j)=>i===j?brush:v)})}>{g>0?<Pic id={'bush_growing_'+g}/>:<b>+</b>}<small>{grades[g]}</small></button>)}</div>
 <h3>Table upgrades</h3><div className="pr-modules">{modules.map((m,i)=><button key={m} aria-pressed={t.upgrades[i]} onClick={()=>setCurrent({upgrades:t.upgrades.map((v,j)=>i===j?!v:v)})}><Pic id={['fan_1','water_pump_2','uv_lamp_3'][i]}/>{m} · {t.upgrades[i]?'On':'Off'}</button>)}</div>
 <Row name="Observed cycle override · min"><Amount name="Observed table cycle" min={1} max={1440} optional value={t.measured} onChange={measured=>setCurrent({measured})}/></Row><Row name="Check tables every · min"><Amount name="Harvest check interval" min={1} max={1440} value={p.cadence} onChange={v=>patch({cadence:v!})}/></Row><a className="pr-inline" href={research(grow)}>Grow Table research →</a></Panel>
 <Panel title="Harvest estimate" cls="pr-summary"><strong className="pr-big">{total('low')}–{total('high')} bags</strong><b>Per harvest · {total('count')} occupied slots × 2–4 bags</b><Row name={'Table '+(table+1)+' cycle'}>{time(current.cycle)}</Row>
 <Row name="Gross sale range">{money(total('lowValue'))}–{money(total('highValue'))}</Row><Row name="Gross per hour">{rateLow===null?'Yield time needed':money(rateLow)+'–'+money(rateHigh)}</Row>
 <p>Base sale values, before Notoriety. For upgraded tables, enter a measured cycle to estimate hourly income.</p>{actions}</Panel></div>}
 {p.mode==='lab'&&<div className="pr-special"><Panel title="Chemical lab"><p>Equipment stages</p><div className="pr-flow"><Tile id={reactorArt} title="Reactor"/><i>›</i><Tile id={'cargo_charge_workbench_lab_freezer_'+p.freezer} title="Freezer"/><i>›</i><Tile id="/research-art/lab-table.webp" title="Lab table"/></div>
 <div className="pr-fields">{(['reactor','freezer'] as const).map(k=><label key={k}>{k==='reactor'?'Reactor':'Freezer'} tier <select value={p[k]} onChange={e=>patch({[k]:+e.target.value})}>{[1,2,3].map(n=><option key={n}>{n}</option>)}</select></label>)}</div>
 <Row name="Reagent canisters"><Amount name="Canisters" value={p.loads} min={1} stepper onChange={v=>patch({loads:v!})}/></Row><div ref={yieldInput}><Row name="Observed sale units per canister"><Amount name="Observed output" optional value={p.yield} onChange={v=>patch({yield:v})}/></Row></div><Row name="Sale price per unit"><Amount name="Observed unit price" optional max={1000000} value={p.unitPrice} onChange={unitPrice=>patch({unitPrice})}/></Row><a className="pr-inline" href={research('cargo_production_workbench_'+p.reactor)}>Reactor research →</a></Panel>
 <Panel title="Lab estimate" cls="pr-summary"><strong className="pr-big">{lab.units===null?'Yield needed':lab.units+' units'}</strong><b>{lab.units===null?'Enter your observed output.':'Estimated output'}</b><Row name="Reactor time">{time(lab.minutes)}</Row><Row name="Freezer capacity">{lab.capacity} slots</Row><Row name="Gross sale value">{money(lab.gross)}</Row><p>Reactor time covers this stage only. Gross sales use your observed yield and unit price.</p>{lab.units===null&&<button className="pr-primary pr-observed" onClick={()=>yieldInput.current?.querySelector('input')?.focus()}>Enter observed yield</button>}{actions}</Panel></div>}
 <div role="status" className="pr-feedback">{message}</div>{copyText&&<textarea readOnly value={copyText} aria-label="Copy plan summary" onFocus={e=>e.target.select()}/>}
 {p.mode!=='craft'&&<><section className="pr-explore"><h2>Explore production</h2><div>{modes.filter(m=>m!==p.mode).map(m=><button key={m} data-mode={m} onClick={()=>{switchMode(m);document.querySelector('.pr-toolbar')?.scrollIntoView({block:'start'})}}><Pic id={m==='farm'?grow:m==='lab'?reactorArt:r.output}/><span><strong>{labels[m]}</strong><small>{m==='farm'?'Configure tables and forecast harvests.':m==='lab'?'Compare stages and cycle times.':'Plan batches and check your materials.'}</small></span></button>)}</div></section>
 <Panel title="How this is calculated"><p>{p.mode==='farm'?'Each occupied slot produces 2–4 bags per harvest. Base values per bag are $4,000, $6,000 and $8,000 by rarity. Harvest checks round each table cycle up to the next check.':'Standard reactor tiers process one canister in 4 × 900, 6 × 530 or 8 × 337 seconds. Output grade probabilities and downstream scheduling are excluded.'}</p><a href={source}>Production data · build 4055 ↗</a></Panel></>}
 <aside className="pr-mobile-bar"><strong>{p.mode==='craft'?(purchases.reduce((n,row)=>n+row.missing,0)+' items missing'):p.mode==='farm'?total('low')+'–'+total('high')+' bags':lab.units===null?'Yield needed':lab.units+' units'}</strong><button className="pr-primary" onClick={save}>Save plan</button></aside>
 </div>;
}
