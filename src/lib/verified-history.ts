import {readItemArchive} from '../../scripts/item-archive.mjs';
import type {CatalogItem} from './catalog-items';
export type HistoryItem = Pick<CatalogItem,'id'|'slug'|'name'|'category'|'categoryName'|'rarity'|'priceMin'|'priceMax'> & {baseSale:number|null;faceValue:number|null};
export interface Capture {date:string; releaseCommit:string; build:number; version:string; items:HistoryItem[]}
export const archive:Capture[] = readItemArchive();

export const historiesBySlug = new Map<string, Map<string,HistoryItem>>();
for (const snapshot of archive) {
  for (const record of snapshot.items) {
    const records = historiesBySlug.get(record.slug) ?? new Map<string,HistoryItem>();
    records.set(record.id, record);
    historiesBySlug.set(record.slug, records);
  }
}
