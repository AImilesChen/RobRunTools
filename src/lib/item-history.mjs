import {eligibleLoot} from './ranking-model.mjs';
export const fields = {
  priceMin: 'Listed minimum', priceMax: 'Listed maximum',
  baseSale: 'Base sale value', faceValue: 'Face value',
  name: 'Name', rarity: 'Rarity', categoryName: 'Category', category: 'Category ID',
};
export const priceFields = ['priceMin', 'priceMax', 'baseSale', 'faceValue'];
export function money(value) {
  return value == null ? 'Unknown' : '$' + value.toLocaleString('en-US');
}
export function displayDate(date) {
  const [day, instant] = date.split('~');
  const label = new Intl.DateTimeFormat('en-GB', {day:'2-digit', month:'short', year:'numeric', timeZone:'UTC'}).format(new Date(day + 'T00:00:00Z'));
  return instant ? label + ' · ' + new Date(Number(instant)).toISOString().slice(11,19) + ' UTC' : label;
}
export function projectItems(rows, expectedCount) {
  if (!Array.isArray(rows) || !rows.length || rows.length !== expectedCount) throw Error('Incomplete item snapshot');
  const ids = new Set();
  return rows.map(row => {
    if (!row || !/^[\w-]+$/.test(row.id ?? '') || ids.has(row.id)) throw Error('Missing or duplicate item ID');
    ids.add(row.id);
    for (const field of ['slug','name','category','categoryName']) {
      if (typeof row[field] !== 'string' || !row[field].trim()) throw Error('Missing ' + field + ' for ' + row.id);
    }
    for (const field of ['priceMin','priceMax']) {
      if (row[field] !== null && (!Number.isSafeInteger(row[field]) || row[field] < 0)) throw Error('Invalid price for ' + row.id);
    }
    if (row.rarity !== null && typeof row.rarity !== 'string') throw Error('Invalid rarity');
    if (row.priceMin !== null && row.priceMax !== null && row.priceMin > row.priceMax) throw Error('Inverted price range');
    return Object.fromEntries(['id','slug',...Object.keys(fields)].map(key=>[key,row[key]]));
  });
}
export function compareRecords(older, newer) {
  const before = new Map(older?.items.map(item=>[item.id,item]));
  const after = new Map(newer.items.map(item=>[item.id,item]));
  const records = [];
  for (const id of new Set([...after.keys(), ...before.keys()])) {
    const left=before.get(id), right=after.get(id);
    const changed = left && right ? Object.keys(fields).filter(key=>left[key]!==right[key]) : [];
    const kinds = [];
    if (!older) kinds.push('Baseline');
    else if (!left) kinds.push('Added');
    else if (!right) kinds.push('Removed');
    else {
      if (changed.some(key=>priceFields.includes(key))) kinds.push('Price');
      if (changed.some(key=>!priceFields.includes(key))) kinds.push('Attribute');
    }
    if (kinds.length) records.push({id, item:right ?? left, left, right, changed, kinds});
  }
  return records;
}
export function priceDifference(a,b) {
  if (a==null || b==null) return null;
  const value=b-a;
  return {value,amount:(value<0?'−':'+')+money(Math.abs(value)),percent:a===0?null:(value/a*100).toLocaleString('en-US',{maximumFractionDigits:1})+'%'};
}
export function itemSeries(archive,id) {
  return archive.map(s=>({date:s.date, build:s.build, version:s.version, record:s.items.find(item=>item.id===id)}));
}

export function catalogVariants(items, tools) {
  const slugs = new Set(items.map(item => item.slug));
  return tools.filter(item => eligibleLoot(item) && !item.catalogId && !slugs.has(item.id));
}

export function variantName(item) {
  return item.name + ' · ' + item.rarity[0].toUpperCase() + item.rarity.slice(1);
}

// Keep quoted ranges, unmodified sale values and cash face values distinct.
export function archiveCatalog(rows, tools) {
  const records = new Map(rows.map(row => [row.id, {...row, baseSale:null, faceValue:null}]));
  const variants = catalogVariants(rows, tools);
  const addVariant = (tool, slug, name) => {
    if (records.has(tool.id)) throw Error('Duplicate archive variant: ' + tool.id);
    records.set(tool.id, {id:tool.id, slug, name, rarity:tool.rarity, category:'valuables',
      categoryName:'Valuables', priceMin:null, priceMax:null, baseSale:null, faceValue:null});
  };
  for (const tool of variants) addVariant(tool, tool.id, variantName(tool));
  const seenTools = new Set();
  const mapped = new Set();
  for (const tool of tools) {
    if (!tool.id || seenTools.has(tool.id)) throw Error('Duplicate or missing tool ID: ' + tool.id);
    seenTools.add(tool.id);
    if (!tool.sellable || tool.available === false) continue;
    let target = tool.catalogId ?? tool.id;
    if (records.has('lottery_ticket') && tool.id === 'lottery_ticket_1') target = 'lottery_ticket';
    if (records.has('lottery_ticket') && tool.channel === 'cash' && tool.id.startsWith('lottery_ticket_')) {
      addVariant(tool, 'lottery_ticket', variantName(tool));
    }
    const record = records.get(target);
    if (!record) continue;
    if (mapped.has(target)) throw Error('Ambiguous sale value for ' + target);
    mapped.add(target);
    const value = tool.sellBase;
    if (value !== null && (!Number.isSafeInteger(value) || value < 0)) throw Error('Invalid sale value: ' + tool.id);
    record[tool.channel === 'cash' ? 'faceValue' : 'baseSale'] = value;
  }
  return [...records.values()];
}
export function hasQuote(record) {
  return priceFields.some(key => record?.[key] != null);
}
export function historyAnchor(record) {
  return record.id === record.slug ? 'price-history' : 'history-' + record.id;
}

// Hydrate one baseline and only the rows that changed in subsequent captures.
export function packArchive(archive) {
  let before=new Map();
  return archive.map(({items,...metadata})=>{
    const next=new Map(items.map(item=>[item.id,item]));
    const changed=items.filter(item=>{
      const old=before.get(item.id);
      return !old || old.slug!==item.slug || Object.keys(fields).some(key=>old[key]!==item[key]);
    });
    const removed=[...before.keys()].filter(id=>!next.has(id));
    before=next;
    return {...metadata,changed,removed};
  });
}
export function unpackArchive(packed) {
  const current=new Map();
  return packed.map(({changed,removed,...metadata})=>{
    for(const id of removed) current.delete(id);
    for(const item of changed) current.set(item.id,item);
    return {...metadata,items:[...current.values()]};
  });
}
