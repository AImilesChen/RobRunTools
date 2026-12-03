import {useEffect, useMemo, useState} from 'react';
import type {ReactNode} from 'react';
import {exampleVehicle, slotsFor, vehiclePlan, vehicleTotals, vehicleTrunks} from '../lib/vehicle-budget.mjs';
import {createShipmentModel, readShipmentPlan, shipmentPlan, shipmentStorageKey} from '../lib/shipment-model.mjs';

type Item = {id:string;name:string;buyPrice:number|null;art:string|null};
type Unlock = {id:string;name:string;cost:number|null;prerequisites:string[];tier:number;years:number};
type Build = {version:number;car:string;ownCar:boolean;fit:Record<string,string>;owned:Record<string,number>};
const key='rr_vehicle_budget_v1';
const groups=['Storage','Performance','Utility'];
const cash=(price:number|null)=>price===null?'Unpriced':'$'+price.toLocaleString('en-US');
const unlockUrl=(id:string)=>'/research/?unlock='+encodeURIComponent(id);
function Art({item}:{item:Item}) {
  return item.art?<img src={item.art} alt="" width="128" height="96" decoding="async"/>:null;
}
function Panel({title,children,cls=''}:{title:string;children:ReactNode;cls?:string}){
  return <section className={'vb-panel '+cls}><h2>{title}</h2>{children}</section>;
}
function Row({label,value}:{label:string;value:ReactNode}){
  return <div className="vb-row"><span>{label}</span><strong>{value}</strong></div>;
}

export default function VehiclePlanner({items,nodes}:{items:Item[];nodes:Unlock[]}) {
  const catalog=useMemo(()=>new Map(items.map(i=>[i.id,i])),[items]);
  const research=useMemo(()=>createShipmentModel(nodes),[nodes]);
  const [build,setBuild]=useState<Build>(exampleVehicle);
  const [isExample,setIsExample]=useState(true);
  const [saved,setSaved]=useState<Build|null>(null);
  const [unlocks,setUnlocks]=useState<string[]>([]);
  const [group,setGroup]=useState('Storage'),[open,setOpen]=useState('bag-1');
  const [search,setSearch]=useState(''),[mobilePicker,setMobilePicker]=useState(false);
  const [message,setMessage]=useState(''),[copyFallback,setCopyFallback]=useState('');
  useEffect(()=>{
    const q=new URLSearchParams(location.search);
    let stored:Build|null=null;
    try{
      const raw=localStorage.getItem(key);
      if(raw){stored=vehiclePlan(JSON.parse(raw));setSaved(stored)}
    }catch{setMessage('Saved build is unavailable. You can still use the planner.')}
    try{
      if(q.has('build')){
        const raw=q.get('build')!;
        if(raw.length>6000) throw Error();
        setBuild(vehiclePlan(JSON.parse(raw)));setIsExample(false);
      }else if(Object.hasOwn(vehicleTrunks,q.get('car')??'')){
        setBuild({version:1,car:q.get('car')!,ownCar:false,fit:{},owned:{}});setIsExample(false);
      }else if(q.has('part')){
        const part=q.get('part')!;
        const target=slotsFor('longhorn_van').find(s=>s.family.parts.includes(part));
        if(!target) throw Error();
        setBuild({version:1,car:'longhorn_van',ownCar:false,fit:{[target.key]:part},owned:{}});
        setGroup(target.family.group);setOpen(target.key);setIsExample(false);
      }else if(stored){setBuild(stored);setIsExample(false)}
    }catch{setBuild(stored??exampleVehicle());setIsExample(!stored);setMessage('Invalid share link. Showing your saved build or the example.')}
    const refresh=()=>{
      try{setUnlocks(readShipmentPlan(localStorage.getItem(shipmentStorageKey),research).draft.unlocked)}
      catch{setUnlocks([]);setMessage('Research progress unavailable. Showing fresh-tree costs.')}
    };
    refresh();window.addEventListener('storage',refresh);
    return ()=>window.removeEventListener('storage',refresh);
  },[research]);

  const item=catalog.get(build.car)!, spec=vehicleTrunks[build.car as keyof typeof vehicleTrunks];
  const slots=slotsFor(build.car), filtered=slots.filter(s=>s.family.group===group);
  const totals=vehicleTotals(build,catalog);
  const goals=[build.car,...totals.shopping.map(i=>i.id)];
  const progress=shipmentPlan({goals,unlocked:unlocks},research);
  const fromZero=shipmentPlan({goals,unlocked:[]},research);
  const allCars=Object.entries(vehicleTrunks).map(([id,trunk])=>({car:catalog.get(id)!,trunk}));
  const cars=allCars.map(entry=>entry.car).filter(i=>i.name.toLowerCase().includes(search.trim().toLowerCase()));
  const purchaseLabel=totals.unknown?'Known subtotal':'Still to spend';
  function update(next:Build){
    setBuild(vehiclePlan(next));setIsExample(false);setMessage('');setCopyFallback('');
  }
  function selectCar(id:string){
    if(id!==build.car){
      const next=vehiclePlan({...build,car:id,ownCar:false});
      const removed=Object.keys(build.fit).length-Object.keys(next.fit).length;
      update(next);setGroup('Storage');setOpen('bag-1');
      setMessage(removed?'Vehicle changed. Removed '+removed+' unavailable slot(s).':'Vehicle changed. Compatible parts retained.');
    }
    setSearch('');setMobilePicker(false);
  }
  function selectPart(slot:string,id:string){
    const fit={...build.fit};
    if(fit[slot]===id) delete fit[slot];else fit[slot]=id;
    update({...build,fit});
  }
  function save(){
    try{localStorage.setItem(key,JSON.stringify(build));setSaved(build);setIsExample(false);setMessage('Build saved on this device.')}
    catch{setMessage('Storage unavailable. Copy the build link to keep your configuration.')}
  }
  async function share(){
    const url=new URL('/tools/vehicle-calculator/',location.origin);
    url.searchParams.set('build',JSON.stringify(build));
    try{await navigator.clipboard.writeText(url.href);setMessage('Build link copied.')}
    catch{setCopyFallback(url.href);setMessage('Select and copy your build link.')}
  }
  return <div className="vb-content container">
    <div className="vb-work">
      <Panel title="Choose a vehicle" cls={'vb-library'+(mobilePicker?' opened':'')}>
        <button className="vb-mobile-choice" aria-expanded={mobilePicker} onClick={()=>setMobilePicker(!mobilePicker)}>Choose vehicle <strong>{item.name} ▾</strong></button>
        <div className="vb-options"><input type="search" value={search} aria-label="Find a vehicle" placeholder="Find a vehicle…" onChange={e=>setSearch(e.target.value)}/>
          {cars.map(c=><button key={c.id} aria-pressed={c.id===build.car} onClick={()=>selectCar(c.id)}><Art item={c}/><span><b>{c.name}</b><small>{cash(c.buyPrice)}</small></span></button>)}
          {!cars.length&&<p>No matching vehicles.</p>}
        </div></Panel>
      <Panel title="Fit your upgrades" cls="vb-fit">
        <div className="vb-car"><div>{isExample&&<small className="vb-example">Example build</small>}<h3 id="vehicle-fit" tabIndex={-1}>{item.name}</h3><small>Tier {research.byId.get(build.car)?.tier} / Purchase price</small><strong>{cash(item.buyPrice)}</strong></div><Art item={item}/></div>
        <div className="vb-mini"><span>{purchaseLabel}</span><strong>{cash(totals.total)}</strong></div>
        <div className="vb-filters" role="group" aria-label="Part category">{groups.map(g=><button key={g} aria-pressed={group===g} onClick={()=>{setGroup(g);setOpen(slots.find(s=>s.family.group===g)!.key)}}>{g}</button>)}</div>
        {group!=='Storage'&&<p className="vb-hint">Plan one part per upgrade line. Individual performance gains and model-specific fit are unverified.</p>}
        {filtered.map(s=><div className="vb-slot" key={s.key}>
          <button className="vb-slot-toggle" aria-expanded={open===s.key} onClick={()=>setOpen(open===s.key?'':s.key)}><strong>{s.label}</strong><span>{build.fit[s.key]?(open===s.key?'1 selected':catalog.get(build.fit[s.key])!.name):'Empty'} {open===s.key?'−':'+'}</span></button>
          {open===s.key&&<div className="vb-parts">{s.family.parts.map((id,i)=>{
            const part=catalog.get(id)!, active=build.fit[s.key]===id;
            return <button key={id} aria-pressed={active} onClick={()=>selectPart(s.key,id)}><i aria-hidden="true">{active?'✓':''}</i><Art item={part}/><span><b>{part.name}</b><small>{s.family.effects?.[i]??s.family.effect}</small></span><strong>{cash(part.buyPrice)}</strong></button>;
          })}</div>}</div>)}
        {group==='Storage'&&!spec.racks&&<p className="vb-hint">This car has no cargo rack slots.</p>}
      </Panel>
      <div className="vb-side">
        <Panel title={purchaseLabel} cls="vb-budget"><strong className="vb-amount">{cash(totals.total)}</strong>
          <p className="vb-budget-note">Vehicle and parts you still need to buy. Research fees appear below.</p>
          {totals.unknown>0&&<p>{totals.unknown} unpriced purchase(s) excluded.</p>}
          <Row label="Vehicle purchase" value={cash(totals.carCost)}/><Row label={'Parts to buy · '+totals.shopping.reduce((n,i)=>n+i.buy,0)} value={cash(totals.partsCost)}/>
          <label className="vb-check"><input type="checkbox" checked={build.ownCar} onChange={e=>update({...build,ownCar:e.target.checked})}/>I already own the vehicle</label>
          <button className="vb-main-action" onClick={save}>Save build</button><div className="vb-links"><button onClick={share}>Copy build link ↗</button>
          {saved&&<button onClick={()=>{update(saved);setOpen('bag-1');setGroup('Storage');setMessage('Saved build restored.')}}>Restore saved</button>}</div>
          {copyFallback&&<input aria-label="Build link" readOnly value={copyFallback} onFocus={e=>e.target.select()}/>}
        </Panel>
        <Panel title="Shopping list" cls="vb-shopping">
          {totals.shopping.map(line=>{
            const part=catalog.get(line.id)!;
            return <div key={part.id}><div className="vb-line"><Art item={part}/><span><b>{part.name}</b><small>{line.buy} to buy</small></span><strong>{cash(line.buy===0?0:line.price===null?null:line.buy*line.price)}</strong></div>
            <label className="vb-check">Already owned <select aria-label={'Already owned '+part.name} value={line.owned} onChange={e=>update({...build,owned:{...build.owned,[part.id]:Number(e.target.value)}})}>{Array.from({length:line.count+1},(_,i)=><option value={i} key={i}>{i}</option>)}</select> of {line.count}</label></div>;
          })}{!totals.shopping.length&&<p>Select a part to start your shopping list.</p>}
          {!!totals.shopping.length&&<button className="vb-text" onClick={()=>update({...build,fit:{},owned:{}})}>Clear fitted parts</button>}
        </Panel></div>
    </div><p className="vb-status" role="status">{message}</p>
    <div className="vb-bottom">
      <Panel title="Trunk preview" cls="vb-trunk"><div className="vb-grid-summary"><div><strong>{spec.rows*6} → {totals.rows*6} item cells</strong><p>6 columns × {totals.rows} rows</p><small>+{totals.rows-spec.rows} item {totals.rows-spec.rows===1?'row':'rows'} · {totals.cargo===spec.cargo?`${totals.cargo} cargo ${totals.cargo===1?'slot':'slots'} (unchanged)`:`Cargo slots: ${spec.cargo} → ${totals.cargo}`}</small></div><div className="vb-grid" aria-hidden="true">{Array.from({length:totals.rows*6},(_,i)=><i key={i} className={i>=spec.rows*6?'extra':''}/>)}</div></div>
        <a className="vb-outline-action" href={'/tools/inventory/?mode=trunk&container='+encodeURIComponent(totals.container)+'&cargoSlots='+totals.cargo}>Open in trunk planner →</a></Panel>
      <Panel title="Research & unlocks"><p>{progress.done.length?'Using your research progress on this device.':'From a fresh research tree'}</p>
        {fromZero.pending.map((n:Unlock)=><Row key={n.id} label={n.name} value={<a href={unlockUrl(n.id)}>{unlocks.includes(n.id)?'Unlocked':cash(n.cost)}</a>}/>)}
        <Row label="Separate research cost" value={cash(progress.knownCost)}/><a className="vb-text" href={unlockUrl(build.car)}>View in Shipment Research Tree →</a>
      </Panel></div>
    <section id="compare-vehicles" className="vb-panel vb-compare" aria-labelledby="vb-compare-title">
      <h2 id="vb-compare-title">Compare the {allCars.length} cars you can budget</h2>
      <p>Compare purchase prices and trunk space before upgrades. Choose a vehicle to plan it with your compatible parts.</p>
      <table aria-labelledby="vb-compare-title"><thead><tr><th scope="col">Vehicle</th><th scope="col">Purchase price</th><th scope="col">Base item cells</th><th scope="col">Cargo slots</th><th scope="col">Planner</th></tr></thead>
        <tbody>{allCars.map(({car,trunk})=><tr key={car.id}>
          <th scope="row"><span className="vb-compare-car"><Art item={car}/>{car.name}</span></th>
          <td><span className="vb-cell-label" aria-hidden="true">Purchase price</span>{cash(car.buyPrice)}</td>
          <td><span className="vb-cell-label" aria-hidden="true">Item cells</span>{trunk.rows*6}</td>
          <td><span className="vb-cell-label" aria-hidden="true">Cargo slots</span>{trunk.cargo}</td>
          <td><button type="button" aria-label={'Plan '+car.name} onClick={()=>{
            selectCar(car.id);
            const heading=document.getElementById('vehicle-fit');
            heading?.focus({preventScroll:true});
            heading?.scrollIntoView({block:'start'});
          }}>Plan vehicle ↑</button></td>
        </tr>)}</tbody></table>
    </section>
    <Panel title="Vehicle budget questions" cls="vb-faq">
      <dl>
        <div><dt>Which of the seven supported cars has the largest stock trunk?</dt><dd>Of the seven vehicles in the planner, the Longhorn Van has the largest stock item grid: 48 cells across eight rows. It also has six separate cargo slots. <a href="#compare-vehicles">Compare stock trunks and prices</a>.</dd></div>
        <div><dt>Should I buy a trunk bag or a cargo rack?</dt><dd>Choose a trunk bag for ordinary items. The basic bag adds one row of six cells, taking the Longhorn Van from 48 to 54. Choose a cargo rack when you need extra cargo slots. The available rack slots depend on the vehicle.</dd></div>
        <div><dt>How much does it cost to upgrade a Longhorn Van I already own?</dt><dd>One basic Trunk Bags upgrade costs $1,200. Buying the $180,000 van as well brings the purchase total to $181,200. Tick “I already own the vehicle” to budget for parts alone, then mark any parts you have in the shopping list.</dd></div>
        <div><dt>How much research cash should I set aside?</dt><dd>On a fresh research tree, unlocking the Longhorn Van and the basic trunk bag costs $70,000 in addition to their purchase prices. Research &amp; unlocks counts shared prerequisites once and deducts unlocks marked in your <a href="/research/">Shipment Research Tree</a>.</dd></div>
      </dl>
    </Panel>
    <Panel title="Prices & sources" cls="vb-sources"><p>Vehicle prices, upgrade prices, trunk capacities and research fees use game build 4055. Open the selected vehicle’s item record to check its purchase price.</p>
      <a href={'/items/'+build.car+'/'}>{item.name} item record →</a> · <a href="/sources/">Game data &amp; artwork →</a></Panel>
    <aside className="vb-bar"><span>{purchaseLabel}<strong>{cash(totals.total)}</strong></span><button className="vb-main-action" onClick={save}>Save build</button></aside>
  </div>;
}
