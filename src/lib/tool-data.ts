import {cargoLinks} from './catalog-cargo';
import {intermediateTrunks} from './vehicle-budget.mjs';
import data from '../data/tool-game-data.json';
import {catalogItemArt} from './catalog-items';
import {catalogItems} from './catalog-items';
import icons from '../../assets/item-icons/sources.json';
import extraIcons from '../../assets/tool-icons/sources.json';
import {variantById} from './ranking-variants';
import { primaryPuzzle, puzzleCatalogId, puzzlePath, puzzleVariantIds } from './puzzle';
const localIcons={...icons,...extraIcons};
const art=(id:string|null)=>id?(Object.hasOwn(localIcons,id)?'/tool-art/'+(localIcons as any)[id].file:catalogItemArt({id} as any)?.src||null):null;
export const toolItems=data.items.map(i=>({...i,art:art(i.artId),url:puzzleVariantIds.has(i.id)?puzzlePath:i.catalogId?'/items/'+i.catalogId+'/':variantById.has(i.id)?'/items/'+i.id+'/':null}));
export const toolWeapons=data.weapons.map(i=>({...i,art:art(i.artId),url:i.catalogId?'/items/'+i.catalogId+'/':null}));
export const toolData={...data,containers:[...data.containers,...intermediateTrunks(data.containers)]};
export const itemById=new Map(toolItems.map(i=>[i.id,i]));
export const itemAliases=new Map<string,string>();
for(const item of toolItems){itemAliases.set(item.sourceId,item.id);itemAliases.set(item.id,item.id);}
itemAliases.set(puzzleCatalogId,primaryPuzzle.id);
for(const [id,key] of cargoLinks)itemAliases.set(id,key);
for(const old of catalogItems){if(itemAliases.has(old.id))continue;const matches=toolItems.filter(i=>i.name.toLowerCase()===old.name.toLowerCase());if(matches.length===1)itemAliases.set(old.id,matches[0].id);}
