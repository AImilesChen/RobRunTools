export const fields = {
  priceMin: 'Listed minimum', priceMax: 'Listed maximum',
  name: 'Name', rarity: 'Rarity', categoryName: 'Category', category: 'Category ID',
};
export const priceFields = ['priceMin', 'priceMax'];
export function money(value) {
  return value == null ? 'Unknown' : '$' + value.toLocaleString('en-US');
}
export function displayDate(date) {
  return new Intl.DateTimeFormat('en-GB', {day:'2-digit', month:'short', year:'numeric', timeZone:'UTC'}).format(new Date(date + 'T00:00:00Z'));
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
    for (const field of priceFields) {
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
