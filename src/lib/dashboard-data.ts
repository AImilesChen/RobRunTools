import {getImage} from 'astro:assets';
import {favoriteRecords} from './favorites-data';
import {toolItems,toolWeapons,toolData} from './tool-data';
import {mapDefinitions,mapPlaces,mapPoints,profilePlaces} from './map-data';
import {buildingIllustration} from './location-visuals';
import city from '../../assets/maps/looty-bay.webp';
import world from '../../assets/maps/world.webp';
import motel from '../../assets/maps/motel.webp';
import prison from '../../assets/maps/prison.webp';
import sales from '../../assets/maps/sales-center.webp';
import settlement from '../../assets/maps/settlements.svg';
export async function dashboardPayload(){
 const assets:Record<string,any>={'looty-bay':city,world,motel,prison,'sales-center':sales,settlements:settlement};
 const maps=await Promise.all(mapDefinitions.map(async m=>{const asset=assets[m.id];return {id:m.id,name:m.name,path:m.path,version:m.version,image:asset.format==='svg'?asset.src:(await getImage({src:asset,width:900,format:'webp'})).src};}));
 const locations=await Promise.all(profilePlaces.map(async p=>{const art=buildingIllustration(p.name,true,p.district);return {id:p.id,name:p.name,url:'/locations/'+p.slug+'/',mapId:p.mapId,u:p.u,v:p.v,art:(await getImage({src:art.image,width:480,format:'webp'})).src};}));
 return {
  items:toolItems.map(({id,name,art,sellBase,available,channel,width,height,stack})=>({id,name,art,sellBase,available,channel,width,height,stack})),weapons:toolWeapons.map(({id,name,art})=>({id,name,art})),
  favorites:favoriteRecords.map(({id,name,url,art,sellBase,group,toolId,weaponId})=>({id,name,url,art,sellBase,group,toolId,weaponId})),
  containerIds:toolData.containers.map(c=>c.id),armorIds:toolData.armor.map(a=>a.id),maps,locations,
  references:[...mapPlaces.map(p=>({key:`${p.mapId}:place:${p.id}`,id:p.id,mapId:p.mapId,kind:'place',name:p.name,u:p.u,v:p.v})),...mapPoints.map(p=>({key:`${p.mapId}:point:${p.id}`,id:p.id,mapId:p.mapId,kind:'point',name:p.name||'Recorded map point',u:p.u,v:p.v}))],gameVersion:toolData.gameVersion,build:toolData.build,
 };
}
