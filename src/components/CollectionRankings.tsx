import {useEffect,useMemo,useRef,useState} from 'react';
import type {Collection} from '../lib/collections';
import type {Counts} from '../lib/collection-totals';
import {rankCollections,selectRankings,sortNames,money,gainText,type Entry,type Sort} from '../lib/collection-rankings';

import {readCounts,progressPrefix} from '../lib/collection-progress';

type Filters={tier:string;sort:Sort};
const defaultFilters=(mine:boolean):Filters=>({tier:'All tiers',sort:mine?'missing':'gain'});
const checklist='/tools/collection-calculator/';
const title=(set:Collection)=>set.tier+' '+set.code;
function Detail({row,mine}:{row:Entry;mine:boolean}){
  const {set,totals}=row;
  const parts=mine?totals.missing:totals.rows;
  return <>
    <div className="detail-head"><img src={set.reward.art} alt=""/><span className="tier">{title(set)} · Selected set</span><h3>{set.name}</h3></div>
    <div className="detailbody"><span className="micro">{mine?(totals.unknown?'Known subtotal':'Missing budget'):'Packing gain'}</span>
      <div className="big">{mine?money(totals.budget):gainText(row.gain)}</div>
      {mine?<><div className="progress"><i style={{width:100*row.have/totals.need+'%'}}/></div><small>{row.have} of {totals.need} pieces owned · {row.missing} missing</small>{totals.unknown>0&&<p>Unpriced pieces are excluded from the subtotal.</p>}</>:
        <><div className="metric">Crate base sale<b>{money(row.crate)}</b></div><div className="metric">Pieces sold loose<b>{money(totals.loose)}</b></div></>}
      <strong className="micro blocklabel">{mine?(parts.length?'Still needed':'Ready to pack'):'Required pieces'}</strong>
      {parts.map(p=><div className="part" key={p.id}><img src={p.art} alt=""/>{p.name}<b>× {mine?p.missing:p.need}</b></div>)}
      <a className="action" href={checklist+'?set='+set.id}>Open set checklist　→</a>
    </div></>;
}

export default function CollectionRankings({sets}:{sets:Collection[]}) {
  const [mine,setMine]=useState(false),[query,setQuery]=useState(''),[page,setPage]=useState(1);
  const [filters,setFilters]=useState<Filters>(defaultFilters(false)),[draft,setDraft]=useState(filters);
  const [selected,setSelected]=useState(''),[compact,setCompact]=useState(false);
  const [saved,setSaved]=useState<Record<string,Counts>>({}),[canRead,setCanRead]=useState(true);
  const sheet=useRef<HTMLDialogElement>(null),detail=useRef<HTMLElement>(null);
  const rows=useMemo(()=>rankCollections(sets,saved),[sets,saved]);
  const list=selectRankings(rows,mine,filters.tier,query,filters.sort);
  const size=compact?5:8, pages=Math.max(1,Math.ceil(list.length/size)), current=Math.min(page,pages);
  const start=(current-1)*size,shown=list.slice(start,start+size);
  const active=shown.find(r=>r.set.id===selected)??shown[0];
  const sortKeys=(mine?['gain','crate','missing','budget']:['gain','crate']) as Sort[];
  const tiers=['All tiers',...new Set(sets.map(s=>s.tier))];
  const draftCount=selectRankings(rows,mine,draft.tier,query,draft.sort).length;

  useEffect(()=>{
    const media=window.matchMedia('(max-width:760px)');
    const resize=()=>{setCompact(media.matches);setPage(1);};
    const load=()=>{try{setSaved(readCounts(sets,localStorage));setCanRead(true);}catch{setCanRead(false);}};
    const onStorage=(e:StorageEvent)=>{if(!e.key||e.key.startsWith(progressPrefix))load();};
    if(new URLSearchParams(location.search).get('view')==='progress'){setMine(true);setFilters(defaultFilters(true));}
    load();resize();
    window.addEventListener('storage',onStorage);window.addEventListener('pageshow',load);media.addEventListener('change',resize);
    return ()=>{window.removeEventListener('storage',onStorage);window.removeEventListener('pageshow',load);media.removeEventListener('change',resize);};
  },[sets]);
  function changeView(personal:boolean){
    setMine(personal);setFilters(defaultFilters(personal));setQuery('');setPage(1);setSelected('');
    const url=new URL(location.href);
    if(personal)url.searchParams.set('view','progress');else url.searchParams.delete('view');
    history.replaceState(null,'',url);
  }
  function apply(next:Filters){setFilters(next);setPage(1);setSelected('');}
  const noProgress=mine&&!rows.some(row=>row.have>0);
  const headings=mine?['#','Collection','Owned','Missing','Budget']:['#','Collection','Crate value','Loose value','Packing gain'];
  return <>
    <div className="toolbar"><div className="views">{[false,true].map(p=><button key={String(p)} className={mine===p?'on':''} aria-pressed={mine===p} onClick={()=>changeView(p)}>{p?'My progress':'All sets'}</button>)}</div>
      <input className="search" type="search" value={query} aria-label="Find a set or item" placeholder="Find a set or item…" onChange={e=>{setQuery(e.target.value);setPage(1);}}/>
      <select value={filters.sort} aria-label="Sort sets" onChange={e=>apply({...filters,sort:e.target.value as Sort})}>{sortKeys.map(k=><option value={k} key={k}>{sortNames[k]}</option>)}</select>
      <button className="filterbtn" aria-haspopup="dialog" onClick={()=>{setDraft(filters);sheet.current?.showModal();}}>Filters ☷</button></div>
    <div className="summaryline" role="status">{mine?'On this device · ':''}{list.length} collections　·　{filters.tier}　·　{sortNames[filters.sort]}</div>
    <div className="grid"><section className="board" aria-label="Collection rankings"><div className="cols">{headings.map(h=><span key={h}>{h}</span>)}</div>
      {shown.map((row,i)=><button className={'row '+(active===row?'sel':'')} key={row.set.id} aria-pressed={active===row} onClick={()=>{setSelected(row.set.id);if(compact){detail.current?.focus({preventScroll:true});detail.current?.scrollIntoView({block:'start'});}}}>
        <span className="rank">{String(start+i+1).padStart(2,'0')}</span><span className="item"><img src={row.set.parts[0].art} alt=""/><span><small>{title(row.set)}</small><b>{row.set.name}</b></span></span>
        <span className="num hide-mobile">{mine?row.have+'/'+row.totals.need:money(row.crate)}</span><span className="num hide-mobile">{mine?row.missing+' '+(row.missing===1?'unit':'units'):money(row.totals.loose)}</span>
        <span className="num em">{mine?money(row.budget):gainText(row.gain)}<small>{mine?row.missing+' missing':filters.sort==='crate'?money(row.crate)+' crate':'Packing gain'}</small></span></button>)}
      {!shown.length&&<div className="empty"><h3>{noProgress?(canRead?'Start a collection':'Progress unavailable'):'No matching sets'}</h3><p>{noProgress?(canRead?'Mark the pieces you own in a set checklist. Your progress will appear here.':'This browser could not read your saved checklists.'):'Try a different item or clear your filters.'}</p>{noProgress?<a href={checklist}>Open collection calculator →</a>:<button onClick={()=>{setQuery('');apply(defaultFilters(mine));}}>Clear filters</button>}</div>}
      {!!shown.length&&<nav className="pages" aria-label="Ranking pages"><small>{start+1}–{start+shown.length} of {list.length}</small>{Array.from({length:pages},(_,i)=><button key={i} aria-label={'Page '+(i+1)} aria-current={current===i+1?'page':undefined} className={current===i+1?'on':''} onClick={()=>{setPage(i+1);setSelected('');}}>{i+1}</button>)}</nav>}
    </section>{active&&<aside className="detail" ref={detail} tabIndex={-1} aria-label="Selected collection"><Detail row={active} mine={mine}/></aside>}</div>
    <dialog ref={sheet} aria-labelledby="rank-filter-title"><div className="dlghead"><h2 id="rank-filter-title">Filter collections</h2><button aria-label="Close filters" onClick={()=>sheet.current?.close()}>×</button></div>
      <h3>Collection tier</h3><div className="choices">{tiers.map(t=><button key={t} aria-pressed={draft.tier===t} className={'chip '+(draft.tier===t?'on':'')} onClick={()=>setDraft({...draft,tier:t})}>{t}</button>)}</div>
      <h3>Sort by</h3><div className="choices">{sortKeys.map(k=><button key={k} aria-pressed={draft.sort===k} className={'chip '+(draft.sort===k?'on':'')} onClick={()=>setDraft({...draft,sort:k})}>{sortNames[k]}</button>)}</div>
      <div className="dlgfoot"><button onClick={()=>setDraft(defaultFilters(mine))}>Reset filters</button><button className="action" onClick={()=>{apply(draft);sheet.current?.close();}}>Show {draftCount} collections　→</button></div></dialog>
  </>;
}
