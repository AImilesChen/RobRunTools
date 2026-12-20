import baseRecords from '../data/base-projects.json';
import { itemRarities, publicItemData } from './catalog-items';
import { variantCatalogItems } from './ranking-variants';
import { priceRange } from './item-value';
import { locationRecords, locationRecordUrl } from './location-records';
import { mapDefinitions, profilePlaces } from './map-data';
import { tools, guides } from './site-catalog';
import { faqSearchEntries } from './faq-content.mjs';
import { prepareSearch } from './site-search.mjs';
import { gameUpdates, updateHref } from './game-updates';
import { primaryPuzzle, puzzleCatalogId, puzzleSearchAliases } from './puzzle';

const itemEntries = [...publicItemData, ...variantCatalogItems]
  .filter(item=>item.id!=='vendor_tree_unknown_item')
  .map(item => ({
  name: item.id==='vendor_card'?'Black Market contact':item.name, href: '/items/' + encodeURIComponent(item.slug) + '/',
  detail: item.categoryName, keywords: item.nameRu ?? '', value: item.priceMin==null&&item.priceMax==null?'':priceRange(item.priceMin, item.priceMax),
  ...(item.id === puzzleCatalogId && {
    detail: `${item.categoryName} · ${itemRarities[primaryPuzzle.rarity]}`,
    aliases: puzzleSearchAliases,
    value: priceRange(primaryPuzzle.sellBase, primaryPuzzle.sellBase),
  }),
  vehicle: item.category === 'vehicles',
}));

export const searchGroups = prepareSearch([
  { label: 'Maps & location guides', entries: [
    ...mapDefinitions.map(map => ({ name: map.name + ' map', href: map.path, detail: map.description, keywords: 'map maps interactive districts ' + map.label })),
    ...profilePlaces.map(place => ({ name: place.name, href: `/locations/${place.slug}/`, detail: place.summary, keywords: place.aliases.join(' ') })),
  ] },
  { label: 'Items', entries: [...itemEntries.filter(entry => !entry.vehicle), ...baseRecords.filter(record=>!record.item).map(record=>({
    name: record.label ?? record.name, href:'/base-building/'+record.id+'/', detail:record.purpose, keywords:record.id+' '+record.use
  }))] },
  { label: 'Vehicles', entries: [
    {name:'Vehicle Rankings', href:'/rankings/vehicles/', detail:'Compare 12 vehicles by stock capacity and purchase price.', keywords:'cars police helicopter trunk cargo cheapest'},
    ...itemEntries.filter(entry => entry.vehicle),
  ] },
  { label: 'Locations', entries: locationRecords.map(record => ({
    name: record.label ?? record.name, href: locationRecordUrl(record.id),
    detail: [record.district, record.building, record.id].filter(Boolean).join(' · '),
    keywords: record.type,
  })) },
  { label: 'Tools', entries: [
    { name: 'ROB RUN Calculators', href: '/tools/', detail: 'Choose a loot value or sale income calculator.', aliases: ['rob run calculator', 'robrun calculator'] },
    ...tools.map(entry => ({ ...entry, detail: entry.text })),
    {
      name: 'Vehicle Trunk Planner', href: '/tools/inventory/?mode=trunk',
      detail: 'Open the inventory tool in vehicle trunk mode.', keywords: 'vehicle car storage packing',
      aliases: ['trunk', 'car trunk', 'vehicle trunk', 'trunk planner'],
    },
  ] },
  { label: 'Guides', entries: guides.map(entry => ({ ...entry, detail: entry.text })) },
  { label: 'FAQ answers', entries: faqSearchEntries },
  { label: 'Updates', entries: gameUpdates.map(update => ({
    name: update.title, href: updateHref(update),
    detail: update.summary, keywords: 'patch notes updates ' + update.topic,
  })) },
]);
