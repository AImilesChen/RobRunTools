import {useEffect, useRef, useState} from 'react';
import type {Collection} from '../lib/collections';
import {collectionTotals, type Counts} from '../lib/collection-totals';

const money = (n: number | null) => n === null ? 'Unknown' : '$'+n.toLocaleString('en-US');
const prefix = 'rr:collection:v1:';
const example: Counts = {earrings_3:1, watch_1:1, jewelry_pouch_1:6};
const initialSet = 'basic-05';
const validCount = (value: number, max: number) => Math.max(0, Math.min(max, Math.trunc(value) || 0));

export default function CollectionCalculator({sets}: {sets:Collection[]}) {
  const [id, setId] = useState(initialSet);
  const [query, setQuery] = useState('');
  const [pickerTier, setPickerTier] = useState<string | null>(null);
  const [onlyMissing, filterMissing] = useState(false);
  const [saved, setSaved] = useState<Record<string, Counts>>({});
  const [demo, setDemo] = useState(false);
  const [available, setAvailable] = useState(true);
  const [message, setMessage] = useState('');
  const [manualCopy, setManualCopy] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);
  const picker = useRef<HTMLDialogElement>(null);
  const set = sets.find(s => s.id === id)!;
  const counts = saved[id] || {};
  const result = collectionTotals(set,counts);
  const done = !result.units;
  const tiers = [...new Set(sets.map(s => s.tier))];
  const normalized = query.trim().toLowerCase();
  const browsingTier = pickerTier ?? set.tier;
  const matches = normalized ? sets.filter(s => [s.tier+' '+s.code,s.name,...s.parts.map(p=>p.name)].some(text=>text.toLowerCase().includes(normalized))) : sets.filter(s => s.tier === browsingTier);
  const related = sets.filter(s => s.tier === set.tier && s.id !== id);
  const suggested = [related[0], related[1], related[related.length-1]];
  const rows = onlyMissing ? result.missing : result.rows;

  useEffect(() => {
    const url = new URL(location.href);
    const chosen = sets.find(s => s.id === url.searchParams.get('set'));
    const isExample = url.searchParams.get('example') === 'jewelry';
    setId(chosen?.id ?? initialSet);
    setDemo(isExample);
    if (isExample) { setSaved({[initialSet]:{...example}}); return; }
    function load() {
      const stored:Record<string, Counts> = {};
      try {
        for (const s of sets) {
          const values:Counts = {};
          for (const part of s.parts) {
            const qty = validCount(Number(localStorage.getItem(prefix+s.id+':'+part.id)),part.need);
            if (qty) values[part.id] = qty;
          }
          stored[s.id] = values;
        }
        setSaved(stored);
      } catch { setAvailable(false); }
    }
    load();
    function sync(event:StorageEvent) { if (!event.key || event.key.startsWith(prefix)) load(); }
    window.addEventListener('storage',sync);
    return () => window.removeEventListener('storage',sync);
  },[sets]);

  function choose(next:Collection) {
    setId(next.id); setQuery(''); filterMissing(false); setMessage(''); setManualCopy(''); setConfirmReset(false);
    picker.current?.close();
    const url = new URL(location.href);
    url.searchParams.set('set',next.id);
    history.replaceState(null,'',url);
  }
  function updateQuantity(partId:string, raw:number, max:number) {
    const value = validCount(raw,max);
    if (!demo) {
      try {
        const key = prefix+id+':'+partId;
        if (value) localStorage.setItem(key,String(value)); else localStorage.removeItem(key);
      } catch { setAvailable(false); }
    }
    setSaved(prev=>({...prev,[id]:{...prev[id],[partId]:value}}));
    setMessage(''); setManualCopy(''); setConfirmReset(false);
  }
  function reset() {
    if (!demo) {
      try { for (const p of set.parts) localStorage.removeItem(prefix+id+':'+p.id); }
      catch { setAvailable(false); }
    }
    setSaved(prev=>({...prev,[id]:{}})); setConfirmReset(false); setMessage('This set was reset.'); setManualCopy('');
  }
  async function copy() {
    const lines = [set.tier+' '+set.code+' · '+set.name,
      ...(done ? ['Ready to pack', ...result.rows.map(p=>p.name+' × '+p.need)] :
        [...result.missing.map(p=>p.name+' × '+p.missing+' · '+(p.buy === null ? 'Unpriced' : money(p.buy*p.missing))),
        (result.unknown ? 'Known subtotal: ' : 'Missing budget: ')+money(result.budget)])];
    const text=lines.join('\n');
    try { await navigator.clipboard.writeText(text); setMessage('List copied.'); }
    catch { setManualCopy(text); setMessage('Select the list below to copy it.'); }
  }
  function tierButtons() {return <div className="tierbar" aria-label="Collection tiers">{tiers.map(t=><button key={t} className={'tab '+(t===browsingTier?'active':'')} aria-pressed={t===browsingTier} onClick={()=>{
    const next=sets.find(s=>s.tier===t)!;
    if(picker.current?.open) {setPickerTier(t); setQuery('');}
    else choose(next);
  }}>{t} <b>{sets.filter(s=>s.tier===t).length}</b></button>)}</div>;}
  function directory() {return <>
    <input className="find" type="search" aria-label="Find a set or item" placeholder="Find a set or item…" value={query} onChange={e=>setQuery(e.target.value)}/>
    <div className="set-list">{matches.map(s=><button className={'set '+(s.id===id?'selected':'')} key={s.id} onClick={()=>choose(s)} aria-pressed={s.id===id}><img src={s.icon} alt=""/><span className="set-info"><small>{s.tier} {s.code}</small><b>{s.name}</b></span><span aria-hidden="true">{s.id===id?'●':'›'}</span></button>)}
    {!matches.length && <p>No matching collections. <button onClick={()=>setQuery('')}>Clear search</button></p>}</div></>;}
  return <div className="wrap">
    <div className="bar" id="collection-workbench"><h2>Choose your collection</h2>{tierButtons()}</div>
    <button className="mobile-selector" aria-haspopup="dialog" onClick={()=>{setQuery('');setPickerTier(set.tier);picker.current?.showModal();}}><span><small>Selected collection</small><b>{set.tier} {set.code} · {set.name}</b></span><strong>Change set　⌄</strong></button>
    <a className="phone-budget" href="#collection-budget"><span>{result.unknown?'Known subtotal':'Missing budget'}</span><b>{money(result.budget)}</b><span>{result.units} units ↓</span></a>
    <div className="work">
      <aside className="library panel"><div className="cap"><h3>{normalized?'Search results':set.tier+' sets'}</h3><small>{matches.length} sets</small></div>{directory()}</aside>
      <section className="check panel"><div className="sethero"><div><label>{set.tier.toUpperCase()} COLLECTION　/　{set.code}</label><h3>{set.name}</h3><p>Collection Table · Slot {set.slot}</p></div><img src={set.icon} alt=""/></div>
        <div className="progress"><div><b>{result.need-result.units} of {result.need} units collected</b><small>{set.parts.length-result.missing.length} / {set.parts.length} item types ready</small></div><div className="track"><div style={{width:(result.need-result.units)*100/result.need+'%'}}/></div></div>
        <div className="filters"><strong>Item checklist</strong><div>{[false,true].map(filter=><button key={String(filter)} aria-pressed={onlyMissing===filter} className={onlyMissing===filter?'on':''} onClick={()=>filterMissing(filter)}>{filter?'Missing '+result.missing.length:'All '+set.parts.length}</button>)}</div></div>
        {rows.map(p=><div className="countrow" key={p.id}><div className="tile"><img src={p.art} alt=""/></div><div className="item"><b>{p.url?<a href={p.url}>{p.name}</a>:p.name}</b><small>Need {p.need} · {p.buy===null?'Price unknown':money(p.buy)+' each'}</small></div>
          <div className="qty"><button aria-label={'Remove one '+p.name} disabled={!p.have} onClick={()=>updateQuantity(p.id,p.have-1,p.need)}>−</button><input type="number" aria-label={'Owned '+p.name} min="0" max={p.need} value={p.have} onFocus={e=>e.target.select()} onChange={e=>updateQuantity(p.id,Number(e.target.value),p.need)}/><button aria-label={'Add one '+p.name} disabled={!p.missing} onClick={()=>updateQuantity(p.id,p.have+1,p.need)}>+</button></div>
          <em className={p.missing?'bad':'good'}>{p.missing?p.missing+' missing':'✓ Ready'}</em></div>)}
        {!rows.length && <p className="local">All required items are ready to pack.</p>}
        <div className="local">{demo ? <>Jewelry example · <a href="?set=basic-05">Open my checklist →</a></> : available?'✓ Progress saved on this device':'Storage unavailable · Progress lasts for this visit'}</div>
      </section>
      <aside id="collection-budget" className={'summary panel '+(done?'finished':'')}><label>{done?'COLLECTION COMPLETE':result.unknown?'KNOWN SUBTOTAL':'MISSING ITEM BUDGET'}</label><div className="large" aria-live="polite">{done?'Ready to pack':money(result.budget)}</div>
        <p>{done?'All '+result.need+' units collected · $0 left to budget.':'Reference cost for '+result.units+' missing units.'} {result.unknown>0 && result.unknown+' unpriced item types excluded.'}</p>
        {result.missing.map(p=><div className="line" key={p.id}><span>{p.name} × {p.missing}</span><b>{p.buy===null?'Unpriced':money(p.buy*p.missing)}</b></div>)}
        <div className="reward-mini"><img src={set.reward.art} alt=""/><div><small>Crate base sale value</small><strong>{money(set.reward.sale)}</strong></div></div>
        <button className="cta" onClick={copy}>{done?'Copy completed set':'Copy missing list'}　→</button>
        {manualCopy && <textarea readOnly aria-label="List to copy" value={manualCopy} onFocus={e=>e.target.select()}/>}
        <div className="subaction">{confirmReset?<><span>Clear this set’s quantities?</span> <button onClick={reset}>Reset</button> <button onClick={()=>setConfirmReset(false)}>Cancel</button></>:<button onClick={()=>setConfirmReset(true)}>Reset this set</button>}</div><small role="status">{message}</small>
      </aside>
    </div>
    <section className="reward-section"><div className="section-title"><h2>What the set returns</h2><small>Base values · before Notoriety</small></div>
      <div className="compare"><div className="reward-hero"><img src={set.reward.art} alt=""/><div><label>PACKED AT THE COLLECTION TABLE</label><h3>{set.reward.name}</h3><strong>{money(set.reward.sale)}</strong><small>Smuggler base sale value</small></div></div>
      <div className="loose"><label>SELL THE PIECES LOOSE</label><div className="loose-art">{set.parts.map(p=><img key={p.id} src={p.art} alt=""/>)}</div><strong>{money(result.loose)}</strong><small>Fence base value · all {result.need} units</small></div></div></section>
    <section className="more"><h2>More {set.tier} collections</h2><div className="cards">{suggested.map(s=><a className="next" key={s.id} href={'?set='+s.id+'#collection-workbench'} onClick={e=>{if(e.ctrlKey || e.metaKey || e.shiftKey || e.altKey)return;e.preventDefault();choose(s);document.getElementById('collection-workbench')?.scrollIntoView();}}><img src={s.icon} alt=""/><div><label>{s.tier.toUpperCase()} {s.code}</label><b>{s.name}</b><small>View checklist →</small></div></a>)}</div></section>
    <dialog className="sheet" aria-labelledby="collection-sheet-title" ref={picker} onClose={()=>{setPickerTier(null);setQuery('');}} onClick={e=>{if(e.target===picker.current && e.clientY<picker.current.getBoundingClientRect().top)picker.current.close();}}><div className="handle"/><div className="cap"><h2 id="collection-sheet-title">Choose a collection</h2><button aria-label="Close collection picker" onClick={()=>picker.current?.close()}>×</button></div>{tierButtons()}{directory()}</dialog>
  </div>;
}
