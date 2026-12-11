import {cleanFavoriteIds,normalizeFavoriteDates} from './favorites-model.mjs';
import {workspaceStorage} from './dashboard-workspace.mjs';
export const FAVORITES_EVENT='rr:favorites';
const KEY = 'rr_favorites';
export function readFavoritesMeta():Record<string,string>{
 try{const value=JSON.parse(workspaceStorage().getItem('rr_favorites_meta_v1')||'{}');if(!value||Array.isArray(value)||typeof value!=='object')return {};return normalizeFavoriteDates(Object.entries(value).filter((entry):entry is [string,string]=>typeof entry[1]==='string'&&Number.isFinite(Date.parse(entry[1]))));}catch{return {};}
}
export function writeFavorites(ids:string[]):string[]{
 const clean=cleanFavoriteIds(ids),previous=readFavorites(),meta=readFavoritesMeta();
 workspaceStorage().setItem(KEY,JSON.stringify(clean));
 try{for(const id of clean)if(!previous.includes(id))meta[id]=new Date().toISOString();for(const id of Object.keys(meta))if(!clean.includes(id))delete meta[id];workspaceStorage().setItem('rr_favorites_meta_v1',JSON.stringify(meta));}catch{}
 window.dispatchEvent(new Event(FAVORITES_EVENT));return clean;
}

export function readFavorites(): string[] {
  const saved: unknown = JSON.parse(workspaceStorage().getItem(KEY) ?? '[]');
  if (!Array.isArray(saved) || saved.some(id => typeof id !== 'string')) {
    throw new Error('The saved items record is unreadable.');
  }
  return cleanFavoriteIds(saved);
}

export function getAll(): string[] {
  try {
    return readFavorites();
  } catch {
    return [];
  }
}

export function isFav(id: string): boolean {
  return getAll().includes(id);
}

export function toggle(id: string): string[] {
  const list = readFavorites();
  const i = list.indexOf(id);
  if (i === -1) {
    list.push(id);
  } else {
    list.splice(i, 1);
  }
  return writeFavorites(list);
}
