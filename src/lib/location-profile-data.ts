import {locationProfiles} from './location-profiles.mjs';
import {toolItems} from './tool-data';
export const locationProfileItems=new Map(toolItems.map(item=>[item.id,item]));
export function resolvedLocationProfile(slug:string){
 const profile=locationProfiles[slug as keyof typeof locationProfiles];
 if(!profile)throw Error('Unknown location profile: '+slug);
 const get=(id:string)=>{const item=locationProfileItems.get(id);if(!item)throw Error('Unknown profile item: '+id);return item;};
 return {...profile,loot:profile.loot.map(row=>({...row,item:get(row.id)})),kit:profile.kit.map(row=>({...row,item:get(row.id)})),refills:profile.refills.map(row=>({...row,item:get(row.id)}))};
}
