import {Fragment, useState} from 'react';
import type {Metric, Vehicle, VehicleType} from '../lib/vehicle-rankings';

const sorts:Record<Metric,string> = {cells:'Largest trunk', cargo:'Most cargo slots', price:'Lowest price'};
const columns:Record<Metric,string> = {cells:'Item cells', cargo:'Cargo slots', price:'Purchase price'};
const typeLabels = {car:'Purchasable car', rental:'Rental car', police:'Police car', aircraft:'Helicopter'};
const acquisition = {
  car:'Research this model in Shipments, then buy the vehicle on your base laptop. Budget separately for parts you want to fit.',
  rental:'Request the Spark at a parking terminal when you have no active car. Its rental does not have a vehicle purchase price.',
  police:'Available through the police role. Compare its stock capacity when choosing a patrol vehicle.',
  aircraft:'Unlock the Romanov R8 through Shipments and purchase it on the base laptop. Its purchase price excludes research.'
};
const metrics:Metric[] = ['cells','cargo','price'];
const money = (amount:number)=>'$'+amount.toLocaleString('en-US');
function value(v:Vehicle, key:Metric) {
  const n=v[key];
  if(n===null) return key==='price' && (v.type==='police'||v.type==='rental')?'N/A':'Unknown';
  return key==='price'?'$'+n.toLocaleString('en-US'):String(n);
}
function Detail({v,rank}:{v:Vehicle;rank:number|null}) {
  const patrol = v.patrol;
  const acquisitionText = patrol
    ? 'All three patrol vehicles carry 12 cargo loads. '+({
        police_car:'Choose the four-seat Guard when the crew needs room.',
        police_longhorn_wild:'The Wild Guard has the highest stock patrol speed and room for two.',
        police_longhorn_outrider:'The Outrider seats four and reaches 103 km/h in stock form.'
      } as Record<string,string>)[v.id]
    : acquisition[v.type];
  return <section className="vr-detail" aria-label={v.name+' details'}>
    <header className="vr-selected-title"><h3>{v.name}</h3>{rank!==null && <b>#{rank}</b>}</header>
    <div className="vr-art"><img src={v.id==='longhorn_van'?'/vehicle-illustrations/van-detail.webp':v.art} alt={'Illustration of '+v.name}/></div>
    <div className="vr-info"><dl>{patrol ? <>
      <div><dt>Seats</dt><dd>{patrol.seats}</dd></div>
      <div><dt>Stock top speed</dt><dd>{patrol.speed} km/h</dd></div>
      <div><dt>Access</dt><dd>Police role</dd></div></> : <>
      {v.expandedCells!==undefined ? <div><dt>Stock → expanded trunk</dt><dd>{v.cells} → {v.expandedCells} cells</dd></div>
        : <div><dt>Item cells</dt><dd>{value(v,'cells')}</dd></div>}
      <div><dt>Stock cargo slots</dt><dd>{value(v,'cargo')}</dd></div>
      <div><dt>Purchase price</dt><dd>{value(v,'price')}</dd></div>
      {v.unlockCost!=null && <div><dt>Fresh-tree research</dt><dd>{money(v.unlockCost)}</dd></div>}
      {v.price!=null && v.unlockCost!=null && <div className="sum"><dt>First purchase</dt><dd>{money(v.price+v.unlockCost)}</dd></div>}
    </>}</dl>

      {v.type==='car' && <a className="vr-action" href={'/tools/vehicle-calculator/?car='+v.id}>Plan this build →</a>}
      {v.type==='aircraft' && <a className="vr-action" href={'/research/?unlock='+v.id}>View research →</a>}
      {v.type==='rental' && <a href="/map/">Find a parking terminal on the map →</a>}
      <details key={v.id}><summary>How to get it</summary><p>{acquisitionText}</p>
      {v.record && <a className="vr-record" href={v.record}>Vehicle item record →</a>}</details>
    </div></section>;
}

export default function VehicleRankings({vehicles,types}:{vehicles:Vehicle[];types:Record<VehicleType,string>}) {
  const [type,setType]=useState<VehicleType|'all'>('all');
  const [metric,setMetric]=useState<Metric>('cells');
  const [selected,setSelected]=useState<string|null>('longhorn_van');
  const list=vehicles.filter(v=>type==='all'||v.type===type).sort((a,b)=>{
    const x=a[metric], y=b[metric];
    if(x===null && y!==null) return 1;
    if(y===null && x!==null) return -1;
    if(x!==null && y!==null && x!==y) return metric==='price'?x-y:y-x;
    return a.name.localeCompare(b.name,'en');
  });
  const current=list.find(v=>v.id===selected)??list[0];
  const rankOf = (v:Vehicle)=>v[metric]===null?null:list.findIndex(row=>row[metric]===v[metric])+1;
  const [expanded,setExpanded]=useState(false);
  function toggle(v:Vehicle) {
    setExpanded(v.id!==current.id || !expanded);
    setSelected(v.id);
  }
  return <>
    <div className="vr-controls" id="vehicle-filters" tabIndex={-1}>
      <div className="vr-types" role="group" aria-label="Vehicle type">
        {(['all',...Object.keys(types)] as (VehicleType|'all')[]).map(key=><button key={key}
          aria-pressed={key===type} onClick={()=>{setType(key);setExpanded(false)}}>
          {key==='all'?'All vehicles':types[key]} <b>{key==='all'?vehicles.length:vehicles.filter(v=>v.type===key).length}</b></button>)}
      </div>
      <div className="vr-sorts" role="group" aria-label="Ranking order"><span>Rank by</span>
        {metrics.map(key=><button key={key} aria-pressed={key===metric} onClick={()=>setMetric(key)}>{sorts[key]}</button>)}
      </div>
    </div>
    <div className="vr-work">
      <div className="vr-board"><div className="vr-boardhead"><h2>Vehicle comparison</h2><small role="status">{list.length} models · Stock specs</small></div>
        <table><thead><tr><th scope="col">Rank</th><th scope="col">Vehicle</th>{metrics.map(key=><th key={key} scope="col" className={metric===key?'active':''}
          aria-sort={key===metric?(key==='price'?'ascending':'descending'):undefined}>{columns[key]}</th>)}</tr></thead>
          <tbody>{list.map(v=>{
            const rank=rankOf(v);
            const chosen=v.id===current.id;
            return <Fragment key={v.id}><tr className={chosen?'chosen':''}>
              <td className="vr-rank">{rank??'—'}</td><th scope="row"><button onClick={()=>toggle(v)} aria-label={'View '+v.name+' details'}>
                <img alt="" src={v.art}/><span>{v.name}<small>{v.patrol
                  ? `Police · ${v.patrol.seats} seats · ${v.patrol.speed} km/h` : typeLabels[v.type]}</small></span></button></th>
              {metrics.map(key=><td key={key} className={'vr-stat '+(key===metric?'active':'')}><small>{columns[key]}</small>{value(v,key)}</td>)}
            </tr>{chosen && expanded && <tr className="vr-inline"><td colSpan={5}><Detail v={v} rank={rank}/></td></tr>}</Fragment>;
          })}</tbody>
        </table></div>
      <aside className="vr-side"><Detail v={current} rank={rankOf(current)}/></aside>
    </div>
    <section className="choiceWrap"><h2 className="editorHead">Choose a vehicle for your run</h2>
      <div className="choices">
        <article className="pick first"><span>First purchase</span><img src="/vehicle-illustrations/use-first.webp" alt=""/>
          <p>Start with a roomy van for ordinary loot and cargo runs.</p><h3>Longhorn Van</h3>
          <dl className="vr-cost-lines"><div><dt>Vehicle price</dt><dd>$180,000</dd></div><div><dt>Fresh-tree research</dt><dd>$50,000</dd></div><div><dt>First purchase</dt><dd>$230,000</dd></div></dl>
          <a href="/tools/vehicle-calculator/?car=longhorn_van">Plan the purchase →</a></article>
        <article className="pick everyday"><span>Everyday loot</span><img src="/vehicle-illustrations/use-everyday.webp" alt=""/>
          <h3>Start with 48 cells</h3><strong>One bag adds 6 cells</strong><p>Fit a basic trunk bag to the Van for $1,200. Its six cargo slots stay available.</p>
          <a href="/tools/inventory/?mode=trunk&container=car%3Alonghorn_van%3Arows%3A9&cargoSlots=6">Check the trunk →</a></article>
        <article className="pick cargo"><span>Cargo runs</span><img src="/vehicle-illustrations/use-cargo.webp" alt=""/>
          <h3>12 slots on patrol</h3><strong>6 on a purchasable Van</strong><p>All three police models share the lead for stock cargo capacity.</p>
          <a href="#vehicle-filters" onClick={()=>{setMetric('cargo');setType('all');setSelected('police_car');setExpanded(false)}}>Compare cargo slots →</a></article>
      </div></section>
  </>;
}
