import data from '../data/tool-game-data.json';
import items from '../data/items.json';
import icons from '../../assets/item-icons/sources.json';
import extraIcons from '../../assets/tool-icons/sources.json';
import {eligibleLoot} from './ranking-model.mjs';
const localIcons={...icons,...extraIcons};
const oldIds=new Set(items.map(i=>i.slug));
export const rankingVariants=data.items.filter(i=>eligibleLoot(i)&&!i.catalogId&&!oldIds.has(i.id)).map(i=>({...i,
 art:'/tool-art/'+(localIcons as any)[i.artId!].file,
 artWidth:(localIcons as any)[i.artId!].width,artHeight:(localIcons as any)[i.artId!].height,
 displayName:`${i.name} · ${i.rarity[0].toUpperCase()+i.rarity.slice(1)}`,
}));
export const variantById=new Map(rankingVariants.map(i=>[i.id,i]));
export const variantCatalogItems=rankingVariants.map(i=>({id:i.id,slug:i.id,name:i.displayName,nameRu:'',category:'valuables',categoryName:'Valuables',rarity:i.rarity,
 priceMin:i.sellBase,priceMax:i.sellBase,url:data.sources.items,source:'Inventory item descriptions · '+data.gameVersion}));
