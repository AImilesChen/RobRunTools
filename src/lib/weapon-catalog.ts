import {toolWeapons,toolItems,toolData} from './tool-data';
import {buildWeaponCatalog,weaponClasses} from './weapon-catalog-model.mjs';
export {weaponClasses,weaponPageSize,weaponPageUrl} from './weapon-catalog-model.mjs';
export type CatalogWeapon = typeof toolWeapons[number] & {
  family:string; mk:number; classId:string; classLabel:string;
  body:number; head:number; shot:number; dps:number; rpm:number; range:number;
  sellBase:number|null; width:number|null; height:number|null; aliases:string; url:string;
};
export const weaponCatalog:CatalogWeapon[]=buildWeaponCatalog(toolWeapons,toolItems);
export const weaponByCatalogId=new Map(weaponCatalog.map(w=>[w.catalogId,w]));
export const weaponClassCatalog=weaponClasses.map(c=>({...c,count:weaponCatalog.filter(w=>w.classId===c.id).length,weapon:weaponCatalog.find(w=>w.id===c.art)!}));
export const weaponReference={gameVersion:toolData.gameVersion,build:toolData.build,reviewed:toolData.reviewed,source:toolData.sources.weapons};
