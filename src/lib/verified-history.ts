import {readItemArchive} from '../../scripts/item-archive.mjs';
import type {CatalogItem} from './catalog-items';
export type HistoryItem = Pick<CatalogItem,'id'|'slug'|'name'|'category'|'categoryName'|'rarity'|'priceMin'|'priceMax'>;
export interface Capture {date:string; build:number; version:string; items:HistoryItem[]}
export const archive:Capture[] = readItemArchive();
