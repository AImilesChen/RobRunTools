import {useEffect,useRef,useState} from 'react';
import type {ReactNode} from 'react';
import {bench,grow,rawCargo,labels,modes,recipes,examplePlan,newTable,grades,modules,storageKey,readPlan,craftTotals,tableTotals,labTotals} from '../lib/production';
import type {Plan,Mode,Table} from '../lib/production';
import {listUrl} from '../lib/workspace-state.mjs';

const money=(value:number|null)=>value===null?'Unknown':'$'+Math.round(value).toLocaleString('en-US');
const time=(minutes:number|null)=>minutes===null?'Enter observed cycle':minutes%60===0?minutes/60+' h':Number(minutes.toFixed(1))+' min';
const art=(id:string)=>id.startsWith('/')?id:'/tool-art/'+id+'.webp';
const reactorArt='/research-art/chemical-reactor.webp';
const source='https://robrunwikijp.com/en/production/';
function Pic({id}:{id:string}){return <img src={art(id)} width="128" height="96" alt="" decoding="async"/>}
function Panel({title,cls='',children}:{title:string;cls?:string;children:ReactNode}){
 return <section className={'pr-panel '+cls}><h2>{title}</h2>{children}</section>;
}
function Tile({id,title}:{id:string;title:string}){return <figure><Pic id={id}/><figcaption>{title}</figcaption></figure>}
function Row({name,children}:{name:string;children:ReactNode}){return <div className="pr-row"><span>{name}</span><strong>{children}</strong></div>}
function Amount({name,value,onChange,min=0,max=9999,optional=false,stepper=false}:{name:string;value:number|null;onChange:(v:number|null)=>void;min?:number;max?:number;optional?:boolean;stepper?:boolean}){
 const [editing,setEditing]=useState<string|null>(null);
 const parse=(s:string)=>/^\d+$/.test(s)&&Number.isSafeInteger(Number(s))&&Number(s)>=min&&Number(s)<=max;
 return <span className={'pr-amount'+(stepper?' stepper':'')}>
 {stepper&&<button aria-label={'Decrease '+name} disabled={(value??min)<=min} onClick={()=>onChange(Math.max(min,(value??min)-1))}>−</button>}
 <input aria-label={name} type="number" aria-invalid={editing!==null && !(optional&&editing==='') && !parse(editing)} min={min} max={max} step="1" inputMode="numeric" placeholder="Unknown" value={editing??value??''}
 onChange={e=>{const s=e.target.value;setEditing(s);if(parse(s))onChange(Number(s));else if(!s&&optional)onChange(null)}}
 onBlur={()=>setEditing(null)} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur()}}/>
 {stepper&&<button aria-label={'Increase '+name} disabled={(value??min)>=max} onClick={()=>onChange(Math.min(max,(value??min)+1))}>+</button>}
 {editing!==null && !(optional&&editing==='') && !parse(editing) && <small role="status" className="pr-error">Enter a whole number from {min} to {max}.</small>}</span>;
}
const research=(id:string)=>'/research/?unlock='+encodeURIComponent(id);
export default function ProductionPlanner(){
 const [p,setPlan]=useState<Plan>(examplePlan);
 const [table,setTable]=useState(0),[brush,setBrush]=useState(1),[search,setSearch]=useState('');
 const [message,setMessage]=useState(''),[copyText,setCopyText]=useState(''),[saved,setSaved]=useState(false),[dirty,setDirty]=useState(false);
 const [picker,setPicker]=useState(false);
 const skipBackup=useRef(false), ready=useRef(false);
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
  const mode=url.get('mode') as Mode;
  if(modes.includes(mode))initial={...initial,mode};
  const r=recipes.find(x=>x.id===url.get('recipe'));if(r)initial={...initial,recipe:r.id,mode:'craft'};
  setPlan(initial);ready.current=true;
 },[]);
 useEffect(()=>{
  if(!ready.current||!saved||!dirty||skipBackup.current)return;
  try{localStorage.setItem(storageKey+'_draft',JSON.stringify(p))}
  catch{setMessage('Draft could not be saved. Copy your plan before leaving.')}
 },[p,saved,dirty]);
 function restore(){
  if(!snapshot.current)return;
  try {localStorage.removeItem(storageKey+'_draft')} catch {setMessage('Cannot remove the stored draft.');return}
  setPlan(snapshot.current);setTable(0);setDirty(false);setCopyText('');setMessage('Saved version restored.');
 }
 function patch(next:Partial<Plan>){setPlan(old=>({...old,...next}));setDirty(true);setMessage('');setCopyText('')}
 function switchMode(mode:Mode){patch({mode});setPicker(false)}
 function clearInputs(){
  if(p.mode==='craft') patch({target:1,owned:0,price:null,lanes:1});
  if(p.mode==='farm'){setTable(0);patch({tables:[newTable()],cadence:1})}
  if(p.mode==='lab') patch({reactor:1,freezer:1,loads:1,yield:null,unitPrice:null});
 }
 function save(){
  try{if(skipBackup.current){const raw=localStorage.getItem(storageKey);if(raw)localStorage.setItem(storageKey+'_backup',raw);
    const draft=localStorage.getItem(storageKey+'_draft');if(draft)localStorage.setItem(storageKey+'_draft_backup',draft);
    skipBackup.current=false}
   localStorage.setItem(storageKey,JSON.stringify(p));localStorage.removeItem(storageKey+'_draft');snapshot.current=p;setSaved(true);setDirty(false);setMessage('Plan saved on this device.')}
  catch{setMessage('Storage unavailable. Copy your plan to keep it.')}
 }
 const craft=craftTotals(p), r=craft.recipe, lab=labTotals(p);
 const t=p.tables[table]??p.tables[0], stats=p.tables.map(x=>tableTotals(x,p.cadence)), current=stats[table]??stats[0];
 const total=(key:'count'|'low'|'high'|'lowValue'|'highValue')=>stats.reduce((sum,s)=>sum+s[key],0);
 const hourly=(key:'lowValue'|'highValue')=>stats.some(s=>s.count&&s.interval===null)?null:stats.reduce((sum,s)=>sum+(s.interval?s[key]*60/s.interval:0),0);
 const rateLow=hourly('lowValue'),rateHigh=hourly('highValue');
 const match=recipes.filter(x=>(x.name+' Contraband Workbench').toLowerCase().includes(search.trim().toLowerCase()));
 function setCurrent(next:Partial<Table>){patch({tables:p.tables.map((v,i)=>i===table?{...v,...next}:v)})}
 function pick(id:string){patch({recipe:id});setPicker(false);setSearch('')}
 const summary=p.mode==='craft'?`${r.name} × ${p.target}\nContraband Cargo: ${craft.required} required, ${p.owned} on hand, ${craft.missing} missing.\nAdditional budget: ${money(craft.budget)}. Station time: ${time(craft.minutes)}.`
 :p.mode==='farm'?`Grow Room · ${p.tables.length} tables\n${total('low')}–${total('high')} bags for one harvest on each table. Gross: ${money(total('lowValue'))}–${money(total('highValue'))}.`
 :`Chemical Lab · reactor tier ${p.reactor}\n${p.loads} canisters · reactor time ${time(lab.minutes)}. Observed units: ${lab.units??'Unknown'}. Gross: ${money(lab.gross)}.`;
 async function copy(){try{await navigator.clipboard.writeText(summary);setMessage('Copied to clipboard.')}catch{setCopyText(summary);setMessage('Select and copy the text below.')}}
 const actions=<div className="pr-actions"><button className="pr-primary" onClick={save}>Save plan</button><button className="pr-link" onClick={copy}>{p.mode==='craft'?'Copy materials list':'Copy summary'} ↗</button><button className="pr-link" onClick={clearInputs}>Clear inputs</button>{saved&&dirty&&<button className="pr-link" onClick={restore}>Restore saved version</button>}<small>Saved plans stay on this device.</small></div>;
 const status=saved?(dirty?'Unsaved changes':'Saved plan'):(dirty?'Current plan':'Example plan');
 return <div className={'pr-app pr-'+p.mode}>
 <div className="pr-toolbar"><div className="pr-modes" aria-label="Production modes" role="group">{modes.map(mode=><button key={mode} aria-pressed={mode===p.mode} onClick={()=>switchMode(mode)}>{labels[mode]}</button>)}</div><small>{status} / {p.mode==='craft'?'Contraband Workbench':labels[p.mode]}</small></div>
 {p.mode==='craft'&&<>
 <div className="pr-work">
 <Panel title="Find a recipe" cls={'pr-library'+(picker?' is-open':'')}>
 <button className="pr-mobile-picker" aria-expanded={picker} onClick={()=>setPicker(!picker)}>Recipe / {r.name} ▾</button>
 <div className="pr-catalog"><input type="search" aria-label="Find a recipe or station" value={search} placeholder="Search recipes or station…" onChange={e=>setSearch(e.target.value)}/>
 {match.map(x=><button key={x.id} aria-pressed={r.id===x.id} onClick={()=>pick(x.id)}><Pic id={x.output}/>{x.name}</button>)}{!match.length&&<p>No matching recipes.</p>}
 <p>Browse by station</p><button className="pr-station-filter" onClick={()=>setSearch('Contraband Workbench')}>Contraband Workbench</button></div></Panel>
 <Panel title={r.name} cls="pr-recipe"><p>Recipe / Contraband Workbench · {r.region}</p>
 <div className="pr-flow"><Tile id={r.input} title="Contraband Cargo"/><i>›</i><Tile id={bench} title="Workbench"/><i>›</i><Tile id={r.output} title={r.name}/></div>
 <div className="pr-cycle"><Row name="Output per batch">1 crate</Row><Row name={'Cycle · '+p.lanes+' active '+(p.lanes===1?'slot':'slots')}>30 min</Row></div>
 <Row name="Target output"><Amount name="Target output" value={p.target} min={1} stepper onChange={v=>patch({target:v!})}/></Row></Panel>
 <Panel title="Batch summary" cls="pr-summary"><strong className="pr-big">{craft.missing} {craft.missing===1?'crate':'crates'}</strong><b>still needed</b>
 <Row name="Planned batches">{craft.batches}</Row><Row name="Station time">{time(craft.minutes)}</Row><Row name="Additional material budget">{money(craft.budget)}</Row>{actions}</Panel>
 <Panel title="Materials checklist" cls="pr-materials"><div className="pr-material-row pr-th"><span>Material</span><span>Required</span><span>On hand</span><span>Missing</span></div>
 <div className="pr-material-row"><a href={'/items/'+rawCargo+'/'}><Pic id={rawCargo}/>Contraband Cargo</a><span><em>Required </em>{craft.required}</span><label><em>On hand </em><Amount name="Materials on hand" stepper value={p.owned} onChange={v=>patch({owned:v!})}/></label><strong><em>Missing </em>{craft.missing} crates</strong></div></Panel>
 </div><div className="pr-pair">
 <Panel title="Station & unlock"><div className="pr-station"><Pic id={bench}/><div><a href={'/items/'+bench+'/'}>Contraband Workbench</a><label>Active slots <select value={p.lanes} onChange={e=>patch({lanes:+e.target.value})}>{[1,2,3].map(n=><option key={n}>{n}</option>)}</select></label><small>Extra slots require bench upgrades.</small><a href={research(bench)}>View research path →</a></div></div></Panel>
 <Panel title="Cost breakdown"><Row name={'Additional inputs · '+craft.missing+(p.price===null?' crates':' × '+money(p.price))}>{money(craft.budget)}</Row><Row name={'Owned inputs · '+Math.min(craft.required,p.owned)+' crates'}>Already on hand</Row><Row name="Input price per crate"><Amount name="Purchase price per crate" value={p.price} optional max={1000000} onChange={price=>patch({price})}/></Row><Row name="Workbench purchase · separate">$20,000</Row><a className="pr-inline" href={listUrl('/tools/sale-calculator/',[{id:r.output,qty:craft.output}])}>Estimate sale of {craft.output} crates →</a></Panel>
 </div></>}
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
 <section className="pr-explore"><h2>Explore production</h2><div>{modes.filter(m=>m!==p.mode).map(m=><button key={m} data-mode={m} onClick={()=>{switchMode(m);document.querySelector('.pr-toolbar')?.scrollIntoView({block:'start'})}}><Pic id={m==='farm'?grow:m==='lab'?reactorArt:r.output}/><span><strong>{labels[m]}</strong><small>{m==='farm'?'Configure tables and forecast harvests.':m==='lab'?'Compare stages and cycle times.':'Plan batches and check your materials.'}</small></span></button>)}</div></section>
 <Panel title="How this is calculated"><p>{p.mode==='craft'?`${craft.batches} batches over ${p.lanes} active slot(s), 30 minutes per wave. Input prices can be edited for your buying location. Research and facility costs are separate.`:p.mode==='farm'?'Each occupied slot produces 2–4 bags per harvest. Base values per bag are $4,000, $6,000 and $8,000 by rarity. Harvest checks round each table cycle up to the next check.':'Standard reactor tiers process one canister in 4 × 900, 6 × 530 or 8 × 337 seconds. Output grade probabilities and downstream scheduling are excluded.'}</p><a href={source}>Production data · build 4055 ↗</a> · <a href="https://robrun.ro/en/productie">Community timing reference ↗</a></Panel>
 <aside className="pr-mobile-bar"><strong>{p.mode==='craft'?craft.missing+' crates missing':p.mode==='farm'?total('low')+'–'+total('high')+' bags':lab.units===null?'Yield needed':lab.units+' units'}</strong><button className="pr-primary" onClick={save}>Save plan</button></aside>
 </div>;
}
