import React, {useMemo, useRef, useState} from 'react';
import {displayDate, fields, money, priceDifference, priceFields} from '../lib/item-history.mjs';

function display(record,key) {
  if (!record) return 'Absent';
  return priceFields.includes(key) ? money(record[key]) : record[key] ?? 'Unknown';
}

function ItemResult({item,left,right,older,newer,art,link,onRemove}) {
  const keys=Object.keys(fields).filter(key=>priceFields.includes(key)
    ? left?.[key]!=null || right?.[key]!=null
    : left && right && left[key]!==right[key]);
  const differences=keys.filter(key=>left?.[key]!==right?.[key]);
  let status='Unchanged across both dates';
  if (!left && !right) status='Absent from both snapshots';
  else if (!left) status='Added by the later snapshot';
  else if (!right) status='Removed by the later snapshot';
  else if (differences.length) status='Changed across these dates';
  else if (!keys.length) status='No price recorded on either date';
  const name=(right ?? left ?? item).name;
  return <article className="ph-result">
    <div className="ph-product">{art && <img src={art} alt=""/>}<div><h3>{name}</h3><p>{status}</p>
    {link && <a href={link}>{name} {link.includes('#')?'price history':'record'} →</a>}
    <button type="button" className="ph-remove" aria-label={'Remove '+name} onClick={onRemove}>Remove</button></div></div>
    {keys.length>0 && <table><thead><tr><th scope="col">Per item</th><th scope="col">{displayDate(older.date)}</th><th scope="col">{displayDate(newer.date)}</th></tr></thead>
    <tbody>{keys.map(key=>{
      const delta=priceFields.includes(key) && priceDifference(left?.[key],right?.[key]);
      return <tr key={key}><th scope="row">{fields[key]}</th><td>{display(left,key)}</td><td>{display(right,key)}{delta && delta.value!==0 && <small>{delta.amount}</small>}</td></tr>;
    })}</tbody></table>}
  </article>;
}

export default function HistoryItemPicker({older,newer,art,links,children}) {
  const before=useMemo(()=>new Map(older?.items.map(i=>[i.id,i])),[older]);
  const after=useMemo(()=>new Map(newer.items.map(i=>[i.id,i])),[newer]);
  const catalog=useMemo(()=>[...new Map([...before,...after]).values()].sort((a,b)=>a.name.localeCompare(b.name)||a.id.localeCompare(b.id)),[before,after]);
  const [selected,setSelected]=useState(()=>catalog.filter(i=>i.id==='gold_bar_1'));
  const [query,setQuery]=useState(''),[open,setOpen]=useState(false),[limit,setLimit]=useState(8);
  const input=useRef(null);
  const term=query.trim().toLowerCase();
  const matches=term?catalog.filter(i=>[i.name,i.id,i.rarity,before.get(i.id)?.name].join(' ').toLowerCase().includes(term)):catalog;
  function add(item) {
    setSelected(list=>list.some(i=>i.id===item.id)?list:[...list,item]);
    setQuery('');setOpen(false);setLimit(8);
  }
  function submit(event) {
    event.preventDefault();
    const exact=term && matches.filter(i=>i.id===term || i.name.toLowerCase()===term);
    if (exact?.length===1) return add(exact[0]);
    if (term && matches.length===1) return add(matches[0]);
    input.current?.focus();setOpen(true);
  }
  return <section className="ph-pane" id="compare-items"><h2>Compare item prices</h2>
    <form onSubmit={submit} className="ph-controls">{children}
    {older && <><label>Find another item<input ref={input} type="search" placeholder="Search name or item ID…" value={query}
      onKeyDown={e=>{if(e.key==='Escape')setOpen(false)}} onChange={e=>{setQuery(e.target.value);setOpen(true);setLimit(8)}}/></label>
    <button className="ph-add">+ Add item</button></>}</form>
    {open && older && <div className="ph-matches"><div className="ph-match-head"><b>Choose an item</b><button type="button" onClick={()=>setOpen(false)}>Close</button></div>
    {matches.slice(0,limit).map(i=><button key={i.id} type="button" disabled={selected.some(s=>s.id===i.id)} onClick={()=>add(i)}>
      {art[i.id] && <img src={art[i.id]} alt=""/>}<span>{i.name}<small>{i.id}</small></span><b>{selected.some(s=>s.id===i.id)?'Added':'+ Add'}</b></button>)}
    {!matches.length && <p role="status">No matching items in these snapshots.</p>}
    {matches.length>limit && <button type="button" onClick={()=>setLimit(limit+12)}>More results</button>}</div>}
    {older?selected.map(item=><ItemResult key={item.id} item={item} left={before.get(item.id)} right={after.get(item.id)} older={older} newer={newer} art={art[item.id]} link={links[item.id]} onRemove={()=>setSelected(list=>list.filter(i=>i.id!==item.id))}/>):<p>A second verified snapshot is needed to compare dates.</p>}
  </section>;
}
