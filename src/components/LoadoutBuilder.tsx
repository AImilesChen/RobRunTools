import {useEffect, useMemo, useRef, useState} from 'react';
import {budget, readPlan, slots, starter} from '../lib/loadout';
import type {Gear, Group, Plan} from '../lib/loadout';
import {listUrl} from '../lib/workspace-state.mjs';

const storageKey = 'rr_loadouts_v1';
const cash = (n: number | null) => n === null ? 'Price unknown' : '$' + n.toLocaleString('en-US');
const titleCase = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
type Saved = {name: string; plan: Plan};
function readSaved(catalog: Map<string, Gear>): Saved[] {
  const rows = JSON.parse(localStorage.getItem(storageKey) || '[]');
  if (!Array.isArray(rows)) throw Error('Saved loadouts are unavailable.');
  return rows.map(row => {
    if (typeof row?.name !== 'string') throw Error('Saved loadout name is unavailable.');
    return {name: row.name, plan: readPlan(row.plan, catalog)};
  });
}
function Art({item}: {item?: Gear}) {
  return item?.art ? <img src={item.art} alt="" width="96" height="76" decoding="async"/> : null;
}

export default function LoadoutBuilder({gear, baseCells}: {gear: Gear[]; baseCells: number}) {
  const catalog = useMemo(() => new Map(gear.map(i => [i.id, i])), [gear]);
  const [plan, setPlan] = useState<Plan>(starter);
  const [group, setGroup] = useState<Group>('Bag');
  const [query, setQuery] = useState('');
  const [pending, setPending] = useState('');
  const [label, setLabel] = useState('');
  const [message, setMessage] = useState('');
  const [copyText, setCopyText] = useState('');
  const [example, setExample] = useState(true);
  const [saved, setSaved] = useState<Saved[]>([]);
  const sheet = useRef<HTMLDialogElement>(null);
  const library = useRef<HTMLElement>(null);
  useEffect(() => {
    const refresh = () => {
      try { setSaved(readSaved(catalog)); }
      catch { setMessage('Saved loadouts could not be read. You can still share a link.'); }
    };
    refresh();
    const onStorage = (ev: StorageEvent) => { if (!ev.key || ev.key === storageKey) refresh(); };
    window.addEventListener('storage', onStorage);
    const params = new URLSearchParams(window.location.search);
    const shared = params.get('kit');
    if (shared !== null) {
      try {
        if (shared.length > 12000) throw Error();
        setPlan(readPlan(JSON.parse(shared), catalog));
        setLabel((params.get('name') || '').slice(0,60));
        setExample(false);
        setMessage('Shared loadout opened. Save it to keep a copy.');
      } catch { setMessage('This link could not be read. Showing the starter loadout.'); }
    }
    return () => window.removeEventListener('storage', onStorage);
  }, [catalog]);

  const totals = budget(plan, catalog);
  const bag = catalog.get(plan.fit.Bag || '');
  const cells = bag?.cells || baseCells;
  const bags = gear.filter(i => i.group === 'Bag').sort((a,b) => a.cells - b.cells);
  const options = (group === 'Bag' ? bags : gear.filter(i => i.group === group))
    .filter(i => (i.name + ' ' + i.rarity).toLowerCase().includes(query.trim().toLowerCase()));
  const fitted = group === 'Supplies' ? '' : plan.fit[group] || '';
  const selected = catalog.get(pending);
  const starterRows = budget(starter(), catalog);
  const packingEntries = Object.entries(plan.supplies).map(([id,qty]) => ({id,qty}));
  const packingUrl = listUrl('/tools/inventory/', packingEntries) + (packingEntries.length ? '&' : '?') + 'container=' + encodeURIComponent(bag?.id || 'no-bag');

  function edit(next: Plan) {
    setPlan(next); setExample(false); setMessage(''); setCopyText('');
  }
  function openGroup(next: Group) {
    setGroup(next); setQuery(''); setPending(next === 'Supplies' ? '' : plan.fit[next] || '');
    if (window.matchMedia('(max-width: 760px)').matches) sheet.current?.showModal();
    else library.current?.focus({preventScroll: true});
  }
  function supplyQty(id: string, count: number) {
    const supplies = {...plan.supplies}, owned = {...plan.owned};
    if (count === 0) { delete supplies[id]; delete owned[id]; }
    else {
      supplies[id] = Math.max(1, Math.min(count, 9999));
      if (owned[id]) owned[id] = Math.min(owned[id], supplies[id]);
    }
    edit({...plan, supplies, owned});
  }
  function equip(id: string) {
    if (group === 'Supplies') { if (id) supplyQty(id, (plan.supplies[id] || 0) + 1); }
    else {
      const fit = {...plan.fit}, owned = {...plan.owned};
      if (fitted !== id) delete owned[fitted];
      if (id) fit[group] = id; else delete fit[group];
      edit({...plan, fit, owned});
    }
    if (sheet.current?.open) sheet.current.close();
  }
  function own(id: string, qty: number) {
    const owned = {...plan.owned};
    if (qty) owned[id] = qty; else delete owned[id];
    edit({...plan, owned});
  }
  function restore(next: Plan, name: string, isExample = false) {
    setPlan(next); setLabel(name); setGroup('Bag'); setQuery(''); setExample(isExample); setCopyText('');
    setMessage(isExample ? 'Starter loadout loaded.' : 'Saved loadout opened.');
    document.getElementById('loadout-workbench')?.scrollIntoView({block: 'start'});
  }
  function save() {
    const name = label.trim() || 'My loadout';
    try {
      const current = readSaved(catalog);
      const others = current.filter(row => row.name.toLowerCase() !== name.toLowerCase());
      if (others.length >= 20) { setMessage('You have 20 loadouts. Remove one or update an existing name.'); return; }
      const next = [{name, plan}, ...others];
      localStorage.setItem(storageKey, JSON.stringify(next));
      setSaved(next); setLabel(name); setMessage('Saved to this browser.');
    } catch { setMessage('Could not save in this browser. Copy a link to keep this kit.'); }
  }
  function removeSave(name: string) {
    try {
      const next = readSaved(catalog).filter(row => row.name !== name);
      localStorage.setItem(storageKey, JSON.stringify(next)); setSaved(next); setMessage('Saved copy removed.');
    } catch { setMessage('Could not remove the saved copy.'); }
  }
  async function copy() {
    const url = new URL('/tools/loadout/', location.origin);
    url.searchParams.set('kit', JSON.stringify(plan));
    if (label.trim()) url.searchParams.set('name', label.trim());
    try { await navigator.clipboard.writeText(url.href); setCopyText(''); setMessage('Loadout link copied.'); }
    catch { setCopyText(url.href); setMessage('Copy the link below.'); }
  }
  function picker(modal: boolean) {
    return <>
      <input type="search" aria-label={'Search ' + group} placeholder={group === 'Bag' ? 'Find a bag…' : 'Search ' + group.toLowerCase() + '…'} value={query} onChange={e => setQuery(e.target.value)}/>
      <div className="lo-options">{options.map(item => <button key={item.id} type="button" className="lo-option" aria-pressed={(modal ? pending : fitted) === item.id} onClick={() => modal ? setPending(item.id) : equip(item.id)}>
        <Art item={item}/><span><strong>{item.name}</strong><small className={'rarity-' + item.rarity}>{titleCase(item.rarity)}</small>{item.cells > 0 && <small>{item.cells} total cells</small>}</span><b>{cash(item.buyPrice)}</b>
      </button>)}{!options.length && <p>No matching gear.</p>}</div>
      {fitted && <button className="lo-link lo-remove" onClick={() => equip('')}>Unequip {group.toLowerCase()}</button>}
    </>;
  }
  return <div className="lo-wrap lo-content">
    <a className="lo-mobile-total" href="#loadout-budget"><strong>Still to buy</strong><b>{cash(totals.remaining)}{totals.missing > 0 && ' + ?'}</b></a>
    <div className="lo-work" id="loadout-workbench">
      <aside className="lo-panel lo-library" tabIndex={-1} ref={library}><h2>Gear library</h2><div className="lo-between"><strong>{group}{group !== 'Supplies' && ' slot'}</strong><small>{options.length} options</small></div>{picker(false)}</aside>
      <section className="lo-panel"><div className="lo-between lo-heading"><h2>Your loadout</h2><small className="lo-example">{example ? 'Example loadout' : 'Edited kit'}</small></div>
        <div className="lo-slots">{slots.map(slot => {
          const item = catalog.get(plan.fit[slot] || '');
          return <button key={slot} className={'lo-slot' + (!item ? ' empty' : '')} aria-pressed={group === slot} onClick={() => openGroup(slot)}>
            <small>{slot}</small><strong>{item?.name || ('Choose ' + (slot === 'Primary weapon' ? 'weapon' : slot.toLowerCase()))}</strong>{item && <><small>{slot === 'Bag' && titleCase(item.rarity) + ' · '}{cash(item.buyPrice)}</small><Art item={item}/></>}
          </button>;
        })}</div>
        <div className="lo-cap"><div className="lo-grid" aria-hidden="true">{Array.from({length: cells}, (_,i) => <i key={i}/>)}</div><div><strong>{cells} total inventory cells</strong><small>{bag ? titleCase(bag.rarity) + ' ' + bag.name : 'No bag'} · 6 × {cells / 6}</small></div></div>
        <div className="lo-supplies"><div className="lo-between"><strong>Carried supplies</strong><button className="lo-link" onClick={() => openGroup('Supplies')}>+ Add supplies</button></div>
        {!packingEntries.length && <small>No supplies added.</small>}{packingEntries.map(({id,qty}) => <div className="lo-supply" key={id}><span>{catalog.get(id)!.name}</span><button aria-label={'Decrease ' + catalog.get(id)!.name} onClick={() => supplyQty(id, qty-1)}>−</button><span>{qty}</span><button disabled={qty >= 9999} aria-label={'Increase ' + catalog.get(id)!.name} onClick={() => supplyQty(id, qty+1)}>+</button></div>)}</div>
        <a className="lo-button" href={packingUrl}>Check bag space →</a>
      </section>
      <aside id="loadout-budget" className="lo-panel lo-budget"><strong className="lo-eyebrow">Still to buy</strong><output aria-live="polite">{cash(totals.remaining)}</output>
        {totals.missing > 0 && <small>Known subtotal · {totals.missing} unpriced {totals.missing === 1 ? 'item' : 'items'} still to buy</small>}
        <div className="lo-line"><span>Full kit value{totals.rows.some(r=>r.item.buyPrice===null) && ' (known)'}</span><strong>{cash(totals.full)}</strong></div>
        <div className="lo-line"><span>Already owned</span><strong>{cash(totals.owned)}</strong></div>
        <div className="lo-between lo-shop-title"><h3>Shopping list</h3><small>Owned</small></div>
        {totals.rows.map(({item,qty,own: n}) => <div className="lo-shopping" key={item.id}><Art item={item}/><strong>{item.name}{qty > 1 && ' × ' + qty}</strong><b title="Full reference value">{cash(item.buyPrice === null ? null : item.buyPrice * qty)}</b>
          {qty === 1 ? <input type="checkbox" checked={n === 1} aria-label={'Already own ' + item.name} onChange={e => own(item.id, e.target.checked ? 1 : 0)}/> : <input className="lo-qty" type="number" min="0" max={qty} value={n} aria-label={'Owned quantity of ' + item.name} onChange={e => own(item.id, Math.max(0, Math.min(qty, Math.trunc(Number(e.target.value) || 0))))}/>}
        </div>)}
        {!totals.rows.length && <p>Select gear to start your shopping list.</p>}
        <input className="lo-name" aria-label="Loadout name" maxLength={60} placeholder="Name this loadout…" value={label} onChange={e => {setLabel(e.target.value);setCopyText('');}}/>
        <div className="lo-actions"><button className="lo-button primary" onClick={save}>Save loadout</button><button className="lo-button" onClick={copy}>Copy link</button></div>
        <small role="status">{message}</small>{copyText && <input readOnly aria-label="Loadout share link" value={copyText} onFocus={e => e.target.select()}/>}
      </aside>
    </div>
    <div className="lo-presets"><section className="lo-panel lo-starter"><div className="lo-kit-art">{starterRows.rows.map(r => <Art key={r.item.id} item={r.item}/>)}</div><div><h3>Starter loadout</h3><p>DP-9 Mk1, Light Body Armor and an Uncommon Sports Bag.</p><b>{cash(starterRows.full)}</b> <button className="lo-button primary" onClick={() => restore(starter(), '', true)}>Load this kit →</button></div></section>
      <section className="lo-panel lo-saved"><Art item={bags[0]}/><div><h3>Your saved loadouts</h3>{!saved.length ? <p>Save a named kit to return to it on this device.</p> : saved.map(row => <div className="lo-saved-row" key={row.name}><button className="lo-link" onClick={() => restore(row.plan, row.name)}>{row.name} →</button><button className="lo-link" onClick={() => removeSave(row.name)} aria-label={'Remove saved ' + row.name}>Remove</button></div>)}</div></section></div>
    <section className="lo-section"><h2>Sports bag prices &amp; inventory space</h2><div className="lo-three">{bags.map(item => <article className={'lo-panel lo-bag ' + item.rarity} key={item.id}><Art item={item}/><div><strong>{titleCase(item.rarity)} {item.name}</strong><small><b>{cash(item.buyPrice)}</b> · {item.cells} total cells</small></div></article>)}</div></section>
    <dialog className="lo-sheet" ref={sheet} aria-labelledby="lo-sheet-title" onClick={e => {if(e.target === sheet.current) sheet.current.close();}}>
      <div className="lo-sheet-inner"><div className="lo-between"><h3 id="lo-sheet-title">{group === 'Supplies' ? 'Add supplies' : 'Choose ' + (group === 'Armor' ? 'armor' : 'a ' + group.toLowerCase())}</h3><button aria-label="Close picker" onClick={() => sheet.current?.close()}>×</button></div>
      {picker(true)}
      {group === 'Bag' && selected && <div className="lo-line"><strong>Upgrade difference</strong><small>{signed(selected.cells-cells)} cells{bag?.buyPrice != null && selected.buyPrice != null && ' · ' + signed(selected.buyPrice-bag.buyPrice, true)}</small></div>}
      <button className="lo-button primary" disabled={!pending} onClick={() => equip(pending)}>{group === 'Supplies' ? 'Add one to kit' : group === 'Bag' && selected ? 'Equip ' + selected.rarity + ' bag' : 'Equip selection'}</button></div>
    </dialog>
  </div>;
}
function signed(n: number, money = false) {
  return (n < 0 ? '−' : '+') + (money ? cash(Math.abs(n)) : Math.abs(n));
}
