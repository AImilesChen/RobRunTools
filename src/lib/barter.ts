import reference from '../data/barter.json';
import {itemById, toolItems} from './tool-data';

export const offers = reference.offers.map(offer => {
  const product = itemById.get(offer.output);
  if (!product?.art) throw new Error('Missing barter output: '+offer.output);
  const ingredients = Object.entries(offer.inputs).map(([id, count]) => {
    const item = itemById.get(id);
    if (!item?.art || !Number.isSafeInteger(count) || count! <= 0) throw new Error('Invalid barter ingredient: '+id);
    return {item, count: count!};
  });
  return {...offer, product, ingredients};
});
export const outputs = [...new Map(offers.map(o=>[o.output,o])).values()];
const inputIds = new Set(offers.flatMap(o=>o.ingredients.map(i=>i.item.id)));
export const searchableInputs = toolItems.filter(i=>inputIds.has(i.id) || /^(action_camera_|usb_1_|tablet_1_|deposit_box_1_|defense_module_|decoder_|police_badge_|gold_bar_1$)/.test(i.id));
export function inputLabel(item:typeof toolItems[number]) {
  return item.id === 'cash_1' ? 'Cash' : item.name+' · '+item.rarity;
}
export const motelMap = '/map/motel/#place=motel-lenny';
