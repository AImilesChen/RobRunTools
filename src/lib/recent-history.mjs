import {canonicalItemId} from './item-route-aliases.mjs';

export const HISTORY_KEY = 'rr_recent_views_v1';
export const HISTORY_LIMIT = 24;
export function cleanHistory(raw) {
  if (!Array.isArray(raw) || raw.length > HISTORY_LIMIT || raw.some(r => !r || !['item','location'].includes(r.kind) || typeof r.id !== 'string' || !r.id || r.id.length > 160 || !Number.isSafeInteger(r.at) || r.at < 0 || r.at > 4102444800000)) throw Error('Recently viewed records could not be read.');
  const seen = new Set();
  return raw.map(({kind,id,at})=>({kind,id:kind==='item'?canonicalItemId(id):id,at}))
    .sort((a,b) => b.at-a.at).filter(r => { const key=r.kind+':'+r.id; if(seen.has(key))return false; seen.add(key); return true; });
}
export function rememberView(storage, kind, id, at=Date.now()) {
  const current=cleanHistory(JSON.parse(storage.getItem(HISTORY_KEY)||'[]'));
  const next=cleanHistory([{kind,id,at},...current.filter(r=>r.kind!==kind||r.id!==id)].slice(0,HISTORY_LIMIT));
  storage.setItem(HISTORY_KEY,JSON.stringify(next));
  return next;
}
