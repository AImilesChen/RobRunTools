import itemData from '../data/items.json';
import { homeGameplayEnabled } from './home-game-media.mjs';
import homeMedia from '../../assets/home-gameplay/sources.json';
import catalogMedia from '../../assets/item-icons/sources.json';
import supplementalMedia from '../../assets/item-icons/supplemental.json';
import {variantCatalogItems,variantById} from './ranking-variants';
import { itemRouteAliases } from './item-route-aliases.mjs';
import { primaryPuzzle, puzzleCatalogId } from './puzzle';

type CatalogRow = (typeof itemData)[number];
export type CatalogItem = Omit<CatalogRow,'priceMin'|'priceMax'|'rarity'> & {
  priceMin:number|null;
  priceMax:number|null;
  rarity:string|null;
};

interface CatalogArt {
  src: string;
  width: number;
  height: number;
  reference?: string;
}

export const itemRarities: Record<string, string> = {
  common: 'Common',
  uncommon: 'Uncommon',
  epic: 'Epic',
  legendary: 'Legendary',
  exotic: 'Exotic',
  none: 'Rarity not provided',
};

export function referencePrice(item: CatalogItem) {
  return item.priceMin ?? item.priceMax;
}

export function compareReferencePrice(a: CatalogItem, b: CatalogItem) {
  return (referencePrice(b) ?? -1) - (referencePrice(a) ?? -1) || a.name.localeCompare(b.name);
}

export const publicItemData = itemData.filter(item => !Object.hasOwn(itemRouteAliases, item.slug));
export const catalogItems = [...publicItemData, ...variantCatalogItems].map(item => item.id === puzzleCatalogId
  ? { ...item, rarity: primaryPuzzle.rarity, priceMin: primaryPuzzle.sellBase, priceMax: primaryPuzzle.sellBase }
  : item).sort(compareReferencePrice);

const categoryIndex = new Map<string, { slug: string; label: string; count: number }>();
for (const item of catalogItems) {
  const category = categoryIndex.get(item.category);
  if (category) category.count++;
  else categoryIndex.set(item.category, { slug: item.category, label: item.categoryName, count: 1 });
}

export const catalogCategories = [...categoryIndex.values()].sort((a, b) => a.label.localeCompare(b.label));

// Keep provenance in the source manifest, but do not emit failed image URLs.
// Four missing scene captures and an unreachable tattoo cover, checked Dec 19.
const retiredPictures = new Set(['cash_loot','cop_salary_box','safe_bank_deposit_box','safe_door_target','tattoo_set_0']);
export function catalogItemArt(item: Pick<CatalogItem, 'id'>, local = false): CatalogArt | null {
  if(item.id==='lottery_ticket') return {src:'/tool-art/lottery_ticket_1.webp',width:124,height:115};
  if (item.id === puzzleCatalogId) return { src: primaryPuzzle.art, width: primaryPuzzle.artWidth, height: primaryPuzzle.artHeight };
  const variant=variantById.get(item.id);
  if(variant)return {src:variant.art,width:variant.artWidth,height:variant.artHeight};
  const icon = catalogMedia[item.id as keyof typeof catalogMedia];
  if (icon) return { src: local ? '/tool-art/' + icon.file : homeGameplayEnabled ? '/catalog-art/' + icon.file : icon.source, width: icon.width, height: icon.height };
  const supplemental = supplementalMedia[item.id as keyof typeof supplementalMedia];
  if (supplemental && !retiredPictures.has(item.id)) return { src: supplemental.source, width: supplemental.width, height: supplemental.height, reference: supplemental.reference };
  const home = homeMedia[item.id as keyof typeof homeMedia];
  if (home?.source.startsWith('https://robrunwiki.net/assets/items/')) {
    return { src: homeGameplayEnabled ? '/gameplay-home/' + home.file : home.source, width: home.width, height: home.height };
  }

  return null;
}

