import recipes from '../data/collection-sets.json';
import {itemById} from './tool-data';

export const collectionPath = '/tools/collection-calculator/';
export const collectionGuidePath = '/guides/collection-table/';
export const collectionGuideExamples = [
  {itemId: 'perfume_4', setId: 'special-07', anchor: 'lacrocas-perfume'},
  {itemId: 'baseball_card_1', setId: 'unique-10', anchor: 'eason-mckinley-card'},
  {itemId: 'laptop_4', setId: 'unique-02', anchor: 'pd-station-laptop'},
] as const;
export const tiers = ['Basic', 'Additional', 'Special', 'Unique'] as const;
const numbers = new Map<string, number>();
const basicIcons = ['alcohol_1','car_parts_parts_6','equipment_1','weapon_cleaning_1','necklace_5','vial_3','laptop_1'];

function itemRecord(id: string) {
  const item = itemById.get(id);
  if (!item || !item.art) throw new Error('Missing collection item or artwork: ' + id);
  return {id, name:item.name, art:item.art, buy:item.buyPrice, sale:item.sellBase, url:item.url};
}

export const collections = recipes.map(recipe => {
  const number = (numbers.get(recipe.tier) ?? 0) + 1;
  numbers.set(recipe.tier, number);
  const code = String(number).padStart(2,'0');
  const parts = Object.entries(recipe.items).map(([id, need]) => {
    if (typeof need !== 'number' || !Number.isInteger(need) || need < 1) {
      throw new Error('Invalid quantity for collection ingredient: ' + id);
    }
    return {...itemRecord(id), need};
  });
  const icon = recipe.tier === 'Basic' ? itemRecord(basicIcons[number-1]).art : parts[0].art;
  return {id:recipe.tier.toLowerCase()+'-'+code, tier:recipe.tier, code, name:recipe.name, icon,
    slot:tiers.findIndex(t => t === recipe.tier)+1, reward:itemRecord(recipe.reward), parts};
});

export type Collection = typeof collections[number];
