import React,{useEffect,useState} from 'react';
import {compareRecords,displayDate,fields,itemSeries,money,priceDifference,priceFields,unpackArchive} from '../lib/item-history.mjs';
import HistoryItemPicker from './HistoryItemPicker.jsx';
const rarityOrder=['common','uncommon','epic','legendary','exotic'];
const featured=['gold_bar_1','action_camera_1_cumulative','plot_sale_3','ring_1','watch_1'];
function order(row){const index=featured.indexOf(row.id);return index<0?featured.length:index}
function compareNames(a,b) {
  const family=a.item.slug.localeCompare(b.item.slug);
  if (!family) {
    const rank=rarityOrder.indexOf(a.item.rarity)-rarityOrder.indexOf(b.item.rarity);
    if(rank) return rank;
  }
  return a.item.name.localeCompare(b.item.name)||a.id.localeCompare(b.id);
}
function fieldValue(field,value){return priceFields.includes(field)?money(value):value??'Unspecified'}
function Fact({label,children}){return <div className="history-fact"><span>{label}</span><strong>{children}</strong></div>}
function SelectedRecord({row,archive,older,newer,link,art,evidence}){
 const {item,left,right}=row;
 return <><small className="history-kicker">{older?'Selected change':'Selected baseline item'}</small>
 <div className="history-art">{art?<img src={art} alt=""/>:<span>Image unavailable</span>}</div><h3>{item.name}</h3><p className="history-sub">{item.categoryName} · {item.rarity??'Rarity unspecified'}</p>
 {older&&row.changed.length>0?row.changed.map(key=>{
   const diff=priceFields.includes(key)&&priceDifference(left[key],right[key]);
   return <div className="history-field" key={key}><b>{fields[key]}</b><Fact label={displayDate(older.date)}>{fieldValue(key,left[key])}</Fact><Fact label={displayDate(newer.date)}>{fieldValue(key,right[key])}</Fact>{diff&&<Fact label="Difference">{diff.amount}{diff.percent!==null?' · '+diff.percent:''}</Fact>}</div>;
 }):<>{priceFields.filter(k=>item[k]!=null).map(k=><Fact key={k} label={fields[k]}>{money(item[k])}</Fact>)}<Fact label={row.kinds.includes('Removed')?'Last compared record':'Captured'}>{displayDate((right?newer:older).date)}</Fact></>}
 {link?<a className="history-cta" href={link}>{link.includes('#')?'View item history →':'Open item record →'}</a>:<details><summary>View archived history</summary>{itemSeries(archive,row.id).map(s=><Fact key={s.date} label={displayDate(s.date)}>{s.record?priceFields.filter(k=>s.record[k]!=null).map(k=>fields[k]+' '+money(s.record[k])).join(' · ')||'No quote':'Absent'}</Fact>)}</details>}
 <p className="history-note">{older?(evidence?.reason==='correction'?'Reviewed catalog correction.':evidence?.reason==='game'?'Confirmed in the linked official announcement.':'Observed in the catalog. Official cause unconfirmed.'):'First observation · no earlier price to compare.'} {evidence?.url&&<a href={evidence.url}>Read official update ↗</a>}</p></>;
}
export default function ChangeExplorer({packed,links,art,evidence={}}){
 const archive=React.useMemo(()=>unpackArchive(packed),[packed]);
 const [last,setLast]=useState(archive.length-1),[first,setFirst]=useState(Math.max(0,archive.length-2));
 const [filter,setFilter]=useState('All'),[query,setQuery]=useState(''),[limit,setLimit]=useState(5),[chosen,setChosen]=useState(null);
 useEffect(()=>{
   const params=new URLSearchParams(window.location.search);
   const from=archive.findIndex(s=>s.date===params.get('from'));
   const to=archive.findIndex(s=>s.date===params.get('to'));
   if(from>=0 && to>from){setFirst(from);setLast(to);}
   if(params.get('item')){setChosen(params.get('item'));setQuery(params.get('item'));}
 },[archive]);
 const newer=archive[last],older=last>0?archive[first]:null;
 const records=React.useMemo(()=>compareRecords(older,newer).sort((a,b)=>order(a)-order(b)||compareNames(a,b)),[older,newer]);
 const filtered=records.filter(r=>(filter==='All'||r.kinds.includes(filter))&&[r.item.name,r.id,r.item.rarity,r.item.categoryName].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
 const visible=filtered.slice(0,limit);
 function reset(){setLimit(5);setQuery('');setFilter('All');setChosen(null)}
 function options(group){return group.map(s=><option key={s.date} value={archive.indexOf(s)}>{displayDate(s.date)}</option>)}
 return <><HistoryItemPicker older={older} newer={newer} art={art} links={links}>
 <label>From · Build {older?.build??newer.build}<select aria-label="From" disabled={!older} value={first} onChange={e=>{setFirst(+e.target.value);reset()}}>{options(older?archive.slice(0,last):[newer])}</select></label>
 <label>To · Build {newer.build}<select aria-label="To" disabled={!older} value={last} onChange={e=>{const next=+e.target.value;setLast(next);setFirst(Math.min(first,next-1));reset()}}>{older?options(archive.slice(1)):<option value={last}>Awaiting next snapshot</option>}</select></label></HistoryItemPicker>
 <section id="change-log" className="ph-pane"><h2>{older?'What changed?':'Baseline items'}</h2>
 <p>{older?<>{records.length} {records.length===1?'record changed':'records changed'} between {displayDate(older.date)} and {displayDate(newer.date)}. {older.build===newer.build?'Both captures use build '+newer.build+'.':'Build '+older.build+' → '+newer.build+'.'}</>:'Browse the first verified capture.'}</p>
 {older && <div className="history-filters">{['All','Price','Attribute','Added','Removed'].map(k=><button key={k} aria-pressed={filter===k} onClick={()=>{setFilter(k);setLimit(5)}}>{k} {k==='All'?records.length:records.filter(r=>r.kinds.includes(k)).length}</button>)}</div>}
 <details className="ph-search-log" open={query?true:undefined}><summary>Search change log</summary><input type="search" aria-label="Search changed records" value={query} onChange={e=>{setQuery(e.target.value);setLimit(5)}}/></details>
 <div className="ph-log-head"><span>Item / field</span><span>Before · {older?displayDate(older.date):'—'}</span><span>After · {displayDate(newer.date)}</span><span>Reason</span></div>
 {visible.map(r=>{
   const keys=r.changed.length?r.changed:priceFields.filter(k=>r.item[k]!=null);
   const proof=evidence[[older?.date,newer.date,r.id].join('/')];
   const reason=!older?'First observation':proof?.reason==='correction'?'Catalog correction':proof?.reason==='game'?'Confirmed game update':'Cause unconfirmed';
   return <React.Fragment key={r.id}><button type="button" className="ph-log-row" aria-expanded={chosen===r.id} onClick={()=>setChosen(chosen===r.id?null:r.id)}>
     <span className="ph-identity">{art[r.id]&&<img src={art[r.id]} alt=""/>}<span><b>{r.item.name}</b><small>{keys.map(k=>fields[k]).join(' · ')||r.kinds.join(' · ')}</small></span></span>
     {[r.left,r.right].map((record,i)=><span key={i}><small className="ph-mobile">{i?'After':'Before'}</small>{keys.length?keys.map(k=><b key={k}>{record?fieldValue(k,record[k]):'Absent'}</b>):record?'Present':'Absent'}</span>)}
     <span className="ph-reason">{reason} {chosen===r.id?'▴':'▾'}</span></button>
     {chosen===r.id && <div className="history-box history-selected"><SelectedRecord row={r} archive={archive} older={older} newer={newer} link={links[r.id]} art={art[r.id]} evidence={proof}/></div>}</React.Fragment>;
 })}
 {!filtered.length && <p role="status">{query.trim()?'No changes match this search.':filter==='All'?'No records changed between these snapshots.':'No '+({Attribute:'attribute changes',Price:'price changes',Added:'added records',Removed:'removed records'}[filter])+' between these snapshots.'}</p>}
 {limit<filtered.length&&<button className="ph-more" onClick={()=>setLimit(limit+25)}>Show more ↓</button>}</section></>;
}
