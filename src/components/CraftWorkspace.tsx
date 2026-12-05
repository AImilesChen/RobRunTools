import {useMemo, useState} from 'react';
import {bench, facilities, materialTotals, rawCargo, recipes, setTarget, type Plan} from '../lib/production';
import {createShipmentModel, shipmentClosure, shipmentPlan} from '../lib/shipment-model.mjs';
import {listUrl} from '../lib/workspace-state.mjs';
import {Amount, Panel, Pic, Row, Tile, money, time} from './ProductionControls';

export type ResearchRecord = {id:string;name:string;cost:number|null;prerequisites:string[]};
type Props = {
 p:Plan; patch:(change:Partial<Plan>)=>void; records:ResearchRecord[]; imported:string;
 onSave:()=>void; onCopy:()=>void; onClear:()=>void; onRestore? :()=>void;
};
const catalog = [
 ...recipes.map(r=>({id:r.id,name:r.name,art:r.output,type:'Cargo',note:r.region})),
 ...facilities.map(f=>({id:f.id,name:f.name,art:f.id,type:'Facilities',note:'Facility'})),
];
const researchUrl=(id:string)=>'/research/?unlock='+encodeURIComponent(id);

export default function CraftWorkspace({p,patch,records,imported,onSave,onCopy,onClear,onRestore}:Props){
 const selected=catalog.find(c=>c.id===p.selected)!;
 const recipe=recipes.find(r=>r.id===p.selected);
 const otherFacility=selected.id!==bench&&!recipe;
 const [search,setSearch]=useState('');
 const [chosenType,setType]=useState<string|null>(null);
 const type=chosenType??selected.type;
 const [picker,setPicker]=useState(false);
 const [onlyMissing,setOnlyMissing]=useState(false);
 const model=useMemo(()=>createShipmentModel(records),[records]);
 const totals=materialTotals(p);
 const station=recipe?.station??selected.id;
 const researched=p.researched.includes(station),owned=p.ownedFacilities.includes(station);
 const planned=p.targets.some(t=>t.id===selected.id);
 const needsBench=totals.lines.length>0||p.targets.some(t=>t.id===bench);
 const facilityGoals=p.targets.filter(t=>facilities.some(f=>f.id===t.id)).map(t=>t.id);
 const unlockGoals=needsBench?[...new Set([...facilityGoals,bench])]:facilityGoals;
 const research=shipmentPlan({goals:unlockGoals,unlocked:[...shipmentClosure(p.researched,model)]},model);
 const pending=facilityGoals.filter(id=>id!==bench&&!p.ownedFacilities.includes(id)).length;
 const matches=catalog.filter(c=>(type==='All targets'||c.type===type)&&
    (c.name+' '+c.note+(c.type==='Cargo'?' Contraband Workbench':'')).toLowerCase().includes(search.trim().toLowerCase()));
 function choose(id:string){
  setType(null);
  const next=recipes.find(r=>r.id===id);
  patch({selected:id,target:p.targets.find(t=>t.id===id)?.qty??1,...(next?{recipe:next.id}:{})});
  setPicker(false);
 }
 function mark(field:'researched'|'ownedFacilities'){
  const values=p[field];
  patch({[field]:values.includes(station)?values.filter(x=>x!==station):[...values,station]});
 }
 function update(){patch({targets:setTarget(p.targets,selected.id,recipe?p.target:1)})}
 const toggles=<div className="pr-flags">{([['Research unlocked','researched',researched],['Facility owned','ownedFacilities',owned]] as const).map(([name,field,on])=>
  <label key={field}>{name}<input type="checkbox" checked={on} onChange={()=>mark(field)}/></label>)}</div>;
 const saleEntries=totals.lines.map(l=>({id:l.recipe.output,qty:l.batches*l.recipe.yield}));
 return <>
 <div className="pr-work pr-resource-work">
  <Panel title="Choose a target" cls={'pr-library'+(picker?' is-open':'')}>
   <button className="pr-mobile-picker" aria-expanded={picker} onClick={()=>setPicker(!picker)}><small>Choose a target</small><strong>{selected.name}</strong><span aria-hidden="true">⌄</span></button>
   <div className="pr-catalog">
    <input aria-label="Search production targets" type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search targets or station…"/>
    <label>Target type<select value={type} onChange={e=>setType(e.target.value)}>{['All targets','Cargo','Facilities'].map(t=><option key={t}>{t}</option>)}</select></label>
    {matches.map(c=><button key={c.id} aria-pressed={c.id===selected.id} onClick={()=>choose(c.id)}><Pic id={c.art}/><span>{c.name}<small>{c.note}</small></span></button>)}
    {!matches.length&&<p>No matching targets. Try a different name or type.</p>}
    {recipe&&<div className="pr-station-link"><small>Station</small><button onClick={()=>choose(bench)}><Pic id={bench}/>Contraband Workbench →</button></div>}
   </div>
  </Panel>
  <Panel title={selected.name} cls="pr-recipe">
   {recipe?<><p>Recipe / Contraband Workbench · {recipe.region}</p>
    <div className="pr-flow"><Tile id={recipe.input} title="Contraband Cargo"/><i>›</i><Tile id={bench} title="Workbench"/><i>›</i><Tile id={recipe.output} title={recipe.name}/></div>
    <div className="pr-cycle"><Row name="Output per batch">{recipe.yield} crate</Row><Row name="Cycle per slot">{time(recipe.minutes)}</Row></div>
    <Row name="Target quantity"><Amount key={selected.id} min={1} name="Target quantity" value={p.target} stepper onChange={v=>patch({target:v!})}/></Row>
   </>:<>
    <div className="pr-facility-art"><Pic id={selected.art}/></div>
    <p>{imported===selected.id?'Imported from the research tree.':'Facility goal'} · <a href={researchUrl(station)}>View research path →</a></p>
    {toggles}
   </>}
   <button className="pr-primary pr-update" onClick={update} disabled={planned&&!recipe}>{planned?(recipe?'Update target':'In your plan'):'Add to plan'}</button>
  </Panel>
  <Panel title="My plan" cls="pr-summary pr-resource-summary">
   {p.targets.length===0&&<p>Choose a target and add it to start your plan.</p>}
   {p.targets.map(t=>{const c=catalog.find(c=>c.id===t.id)!;return <div className="pr-goal" key={t.id}>
    <button onClick={()=>choose(t.id)} aria-label={'Edit '+c.name}><Pic id={c.art}/><span>{c.name}<small>{c.note}</small></span><b>×{t.qty}</b></button>
    <button aria-label={'Remove '+c.name} onClick={()=>patch({targets:p.targets.filter(v=>v.id!==t.id)})}>×</button></div>})}
   {totals.lines.length>0&&<><Row name="Material budget"><em className="pr-budget">{totals.budget===null?'Price needed':money(totals.budget)}</em></Row><Row name="Unit price per crate">{money(p.price)}</Row></>}
   {pending>0&&<p className="pr-pending">Cost pending · {pending} facility {pending===1?'has':'goals have'} unverified purchase or construction requirements.</p>}
   {unlockGoals.length>0&&<details className="pr-costs" open={!totals.lines.length}><summary>Research & facility costs</summary>
    <Row name="Remaining research">{money(research.knownCost)}{research.unknownCost>0?' + unpriced unlocks':''}</Row>
    {needsBench&&<Row name="Workbench purchase">{p.ownedFacilities.includes(bench)?'Already owned':money(20000)}</Row>}
    {research.pending.map((n:ResearchRecord)=><a key={n.id} href={researchUrl(n.id)}>{n.name} · {money(n.cost)} →</a>)}
   </details>}
   <button className="pr-primary pr-save" onClick={onSave}>Save plan</button>
   <div className="pr-secondary-actions">{onRestore&&<button onClick={onRestore}>Restore saved version</button>}<button onClick={onClear}>Clear inputs</button></div>
  </Panel>
 </div>
 {totals.lines.length>0&&<Panel title="Materials checklist" cls="pr-ledger">
  <div className="pr-ledger-grid pr-ledger-head" aria-hidden="true">{['Material','Required','On hand','Missing','Unit price','To buy'].map(s=><span key={s}>{s}</span>)}</div>
  {(!onlyMissing||totals.missing>0)?<div className="pr-ledger-grid pr-ledger-values">
   <a href={'/items/'+rawCargo+'/'}><Pic id={rawCargo}/>Contraband Cargo</a>
   <div><small>Required</small><b>{totals.required}</b></div>
   <label> <small>On hand</small><Amount name="Materials on hand" value={p.owned} max={19998} stepper onChange={v=>patch({owned:v!})}/></label>
   <div><small>Missing</small><b className="pr-gold">{totals.missing}</b></div>
   <label><small>Unit price</small><Amount name="Purchase price per crate" optional max={1000000} value={p.price} onChange={price=>patch({price})}/></label>
   <div><small>To buy</small><b className="pr-gold">{totals.budget===null?'Unpriced':money(totals.budget)}</b></div>
  </div>:<p>All planned materials are on hand.</p>}
  <div className="pr-source-row"><span>{totals.lines.map(l=>l.qty+' '+l.recipe.name).join(' + ')}</span>
   <label><input type="checkbox" checked={onlyMissing} onChange={e=>setOnlyMissing(e.target.checked)}/>Only missing</label><button onClick={onCopy}>Copy list</button></div>
 </Panel>}
 {!recipe&&<><Panel title="Project requirements" cls="pr-requirements"><Row name="Research">{researched?'Unlocked':'Unlock required'}</Row>
  <Row name="Facility ownership">{owned?'Owned':'Not owned'}</Row><Row name={otherFacility?'Construction materials':'Workbench purchase'}>{otherFacility?'Awaiting verification':owned?'Already owned':money(20000)}</Row>
  </Panel><Panel title="Next step" cls="pr-next"><a className="pr-inline" href={researchUrl(station)}>Review {selected.name} in the research tree →</a></Panel></>}
 {recipe&&<Panel title="Preparation order" cls="pr-preparation"><ol>
  <li><b>Research</b><a href={researchUrl(bench)}>Contraband Workbench →</a><label><input type="checkbox" checked={researched} onChange={()=>mark('researched')}/>Unlocked</label></li>
  <li><b>Own station</b><span>Contraband Workbench</span><label><input type="checkbox" checked={owned} onChange={()=>mark('ownedFacilities')}/>Owned</label></li>
  <li><b>Collect materials</b><span>Contraband Cargo</span><strong>{totals.missing} missing</strong></li>
  <li><b>Select site</b>{totals.lines.map(l=><span key={l.recipe.id}>{l.recipe.name} · {l.recipe.region}</span>)}</li>
 </ol><details className="pr-costs"><summary>Station time & sale estimate</summary><label>Active workbench slots <select value={p.lanes} onChange={e=>patch({lanes:+e.target.value})}>{[1,2,3].map(n=><option key={n}>{n}</option>)}</select></label>
 <small>Additional slots require bench upgrades. Times below are per target.</small>{totals.lines.map(l=><Row key={l.recipe.id} name={l.recipe.name}>{l.batches} batches · {time(Math.ceil(l.batches/p.lanes)*l.recipe.minutes)}</Row>)}
 {saleEntries.length>0&&<a href={listUrl('/tools/sale-calculator/',saleEntries)}>Estimate the sale of this batch →</a>}</details></Panel>}
 <section className="pr-guides" aria-label="Crafting and resource planning guide">
  <article><Pic id={recipes[0].output}/><div><h2>How to plan a crafting batch</h2><p>Set the output you want, then enter what you already have. Your stock is shared across every cargo target in this plan.</p><p className="pr-example"><b>Premium Cargo example</b> 6 needed − 2 owned = <strong>4 to buy</strong></p></div></article>
  <article><div><h2>Premium Cargo vs. Rarity Cargo</h2><p>Both use Contraband Cargo at the Contraband Workbench. Check the site requirement before starting your batch.</p><div className="pr-compare">{recipes.map(r=><button key={r.id} onClick={()=>{choose(r.id);document.querySelector('.pr-toolbar')?.scrollIntoView({block:'start'})}}><Pic id={r.output}/><span><b>{r.name}</b><small>{r.region}</small></span></button>)}</div></div></article>
   <article><div><h2>From research to a shopping list</h2><p>Open a facility in the <a href="/research/">Shipments research tree</a> and choose Plan production. Mark research and ownership separately, then copy what you still need.</p><div className="pr-guide-steps"><span><Pic id="/research-art/lab-table.webp"/>Research unlock</span><span><Pic id={bench}/>Own the station</span><span><Pic id={rawCargo}/>Buy missing materials</span></div><a href="/sources/#game-data">Production data · build 4055 →</a></div></article>
 </section>
 </>;
}
