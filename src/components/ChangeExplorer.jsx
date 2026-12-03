import React,{useRef,useState} from 'react';
import {compareRecords,displayDate,fields,itemSeries,money,priceDifference,priceFields} from '../lib/item-history.mjs';
const featured=['gold_bar_1','action_camera_1_cumulative','plot_sale_3','ring_1','watch_1'];
function order(row){const index=featured.indexOf(row.id);return index<0?featured.length:index}
function fieldValue(field,value){return priceFields.includes(field)?money(value):value??'Unspecified'}
function Fact({label,children}){return <div className="history-fact"><span>{label}</span><strong>{children}</strong></div>}
function Metric({value,children}){return <div className="history-metric"><b>{value}</b><span>{children}</span></div>}
function Difference({row}){
  const field=row.changed.find(f=>priceFields.includes(f));
  if(!field)return row.kinds.includes('Attribute')?'Updated':'—';
  const change=priceDifference(row.left[field],row.right[field]);
  if(!change)return row.right[field]===null?'Now unknown':'Now listed';
  return <span className={change.value<0?'history-down':'history-up'}>{change.amount}</span>;
}
function SelectedRecord({row,archive,older,newer,link,art,evidence}){
 const {item,left,right}=row;
 return <><small className="history-kicker">{older?'Selected change':'Selected baseline item'}</small>
 <div className="history-art">{art?<img src={art} alt=""/>:<span>Image unavailable</span>}</div><h3>{item.name}</h3><p className="history-sub">{item.categoryName} · {item.rarity??'Rarity unspecified'}</p>
 {older&&row.changed.length>0?row.changed.map(key=>{
   const diff=priceFields.includes(key)&&priceDifference(left[key],right[key]);
   return <div className="history-field" key={key}><b>{fields[key]}</b><Fact label={displayDate(older.date)}>{fieldValue(key,left[key])}</Fact><Fact label={displayDate(newer.date)}>{fieldValue(key,right[key])}</Fact>{diff&&<Fact label="Difference">{diff.amount}{diff.percent!==null?' · '+diff.percent:''}</Fact>}</div>;
 }):<><Fact label="Listed minimum">{money(item.priceMin)}</Fact><Fact label="Listed maximum">{money(item.priceMax)}</Fact><Fact label={row.kinds.includes('Removed')?'Last compared record':'Captured'}>{displayDate((right?newer:older).date)}</Fact></>}
 {link?<a className="history-cta" href={link+'#price-history'}>View item history →</a>:<details><summary>View archived history</summary>{itemSeries(archive,row.id).map(s=><Fact key={s.date} label={displayDate(s.date)}>{s.record?money(s.record.priceMin):'Absent'}</Fact>)}</details>}
 <p className="history-note">{older?(evidence?.reason==='correction'?'Reviewed catalog correction.':evidence?.reason==='game'?'Confirmed in the linked official announcement.':'Observed in the catalog. Official cause unconfirmed.'):'First observation · no earlier price to compare.'} {evidence?.url&&<a href={evidence.url}>Read official update ↗</a>}</p></>;
}
export default function ChangeExplorer({archive,links,art,evidence={}}){
 const [last,setLast]=useState(archive.length-1),[first,setFirst]=useState(Math.max(0,archive.length-2));
 const [filter,setFilter]=useState('All'),[query,setQuery]=useState(''),[limit,setLimit]=useState(5),[chosen,setChosen]=useState(featured[0]);
 const detail=useRef(null), newer=archive[last],older=last>0?archive[first]:null;
 const records=React.useMemo(()=>compareRecords(older,newer).sort((a,b)=>order(a)-order(b)||a.item.name.localeCompare(b.item.name)||a.id.localeCompare(b.id)),[older,newer]);
 const filtered=records.filter(r=>(filter==='All'||r.kinds.includes(filter))&&[r.item.name,r.id,r.item.rarity,r.item.categoryName].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
 const visible=filtered.slice(0,limit),row=visible.find(r=>r.id===chosen)??visible[0];
 function reset(){setLimit(5);setFilter('All');setChosen(featured[0])}
 function options(group){return group.map(s=><option key={s.date} value={archive.indexOf(s)}>{displayDate(s.date)} · Build {s.build}</option>)}
 function choose(id){setChosen(id);if(window.matchMedia('(max-width:800px)').matches){detail.current.focus({preventScroll:true});detail.current.scrollIntoView({block:'start'})}}
 return <><section className="history-band"><div><small className="history-kicker">{older?'Verified captures':'Verified baseline'} · {newer.version}</small><h2>{older?'Compare snapshots':'First recorded snapshot'}</h2></div>
 <label>{older?'From':'Recorded snapshot'}<select aria-label={older?'From':'Recorded snapshot'} disabled={!older} value={first} onChange={e=>{setFirst(+e.target.value);reset()}}>{options(older?archive.slice(0,last):[newer])}</select></label>
 <label>{older?'To':'Compare with'}<select aria-label={older?'To':'Compare with'} disabled={!older} value={last} onChange={e=>{const next=+e.target.value;setLast(next);setFirst(Math.min(first,next-1));reset()}}>{older?options(archive.slice(1)):<option value={last}>Awaiting next snapshot</option>}</select></label></section>
 <div className="history-metrics"><Metric value={older?records.length:1}>{older?'Changed records':'Verified snapshot'}</Metric><Metric value={older?records.filter(r=>r.kinds.includes('Price')).length:newer.items.length}>{older?'Price changes':'Item records'}</Metric><Metric value={older?records.filter(r=>r.kinds.some(k=>k==='Added'||k==='Removed')).length:newer.build}>{older?'Added or removed':'Game build'}</Metric></div>
 <div className="history-grid"><section className="history-box"><div className="history-head"><h2>{older?'Change log':'Baseline items'}</h2><small className="history-kicker">{older?'Item records':'Selected records'}</small></div>
 {older?<div className="history-filters">{['All','Price','Attribute','Added','Removed'].map(k=><button type="button" key={k} aria-pressed={filter===k} onClick={()=>{setFilter(k);setLimit(5)}}>{k}</button>)}</div>:<p>Browse the first verified capture. Search all {newer.items.length} items by name or variant.</p>}
 <input type="search" className="history-search" aria-label="Find an item" placeholder="Find an item…" value={query} onChange={e=>{setQuery(e.target.value);setLimit(5)}}/>
 <div className="history-thead"><span>Item</span><span>{older?'Change':'Rarity'}</span><span>{older?'Difference':'Listed min.'}</span></div>
 {visible.map(r=><button type="button" className="history-row" key={r.id} aria-pressed={r.id===row?.id} onClick={()=>choose(r.id)}><span className="history-thing">{art[r.id]&&<img src={art[r.id]} alt="" loading="lazy"/>}<strong>{r.item.name}</strong></span><span className="history-kind">{older?r.kinds.join(' + '):r.item.rarity??'Unspecified'}</span><b>{older?<Difference row={r}/>:money(r.item.priceMin)}</b><span aria-hidden="true">›</span></button>)}
 {!visible.length&&<p role="status">{!records.length?'No item records changed between these verified captures.':'No matches. Try another item name or filter.'}</p>}
 <div className="history-foot"><span aria-live="polite">{visible.length} of {filtered.length} records</span>{limit<filtered.length&&<button type="button" onClick={()=>setLimit(n=>n+25)}>Show more ↓</button>}</div>
 </section><aside className="history-box history-selected" ref={detail} tabIndex={-1}>{row?<SelectedRecord row={row} archive={archive} older={older} newer={newer} link={links[row.id]} art={art[row.id]} evidence={evidence[older?.date+'/'+newer.date+'/'+row.id]}/>:<><h2>Record detail</h2><p>Select a matching record to inspect its values.</p></>}</aside></div></>;
}
