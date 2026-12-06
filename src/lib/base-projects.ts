import records from '../data/base-projects.json';
import { catalogItemArt } from './catalog-items';
import { itemById } from './tool-data';
import { shipmentTree, type ShipmentNode } from './shipments';
import { shipmentPlan } from './shipment-model.mjs';

export const baseProjects = records.map(row => {
  const label = row.label ?? row.name;
  const path = row.item || '/base-building/' + row.id + '/';
  const art = itemById.get(row.id)?.art ?? catalogItemArt({id:row.item.split('/')[2] || row.id},true)?.src;
  const chain: ShipmentNode[] = shipmentPlan({goals:row.node ? [row.node] : [],unlocked:[]},shipmentTree).pending;
  if (row.node && !chain.length) throw Error('Missing base research node: '+row.node);
  return {...row,label,path,art,chain};
}).sort((a,b)=>a.label.localeCompare(b.label,'en'));
export type BaseProject = typeof baseProjects[number];
export const projectsById = new Map(baseProjects.map(project=>[project.id,project]));
export const projectsByPath = new Map(baseProjects.map(project=>[project.path,project]));
export const baseMoney = (value:number|null|undefined) => value == null ? 'Unlisted' : '$'+value.toLocaleString('en-US');
export const baseDirectory = '/base-building/';
