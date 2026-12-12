import guideCatalog from '../data/guide-catalog.json';
export const tools = [
  {href:'/barter/', name:'Barter Finder', text:'Check trade materials, alternate recipes and where to exchange them.', keywords:'lenny motel suspicious door barter trade drill camera decoder fuse id card evidence', aliases:['trades','goods for goods']},
  {href:'/base-building/', name:'Base Building Directory', text:'Find structures, equipment, research fees and installation requirements for your plot.', keywords:'base building construction housing furniture fittings workbench warehouse land title', aliases:['base planner','buildings'] },
  { href: '/tools/cycle-planner/', name: '7-Day Cycle Planner', text: 'Plan tasks for each day before the Federal Raid.', keywords: 'seven day week checklist server lifetime wipe tasks', aliases: ['cycle planner','seven day planner'] },
  { href: '/tools/collection-calculator/', name: 'Collection Calculator', text: 'Track set pieces, budget for missing items and compare crate values.', keywords: 'collection table crate set checklist missing jewelry calculator', aliases: ['collections','collection budget'] },
  { href: '/tools/loadout/', name: 'Loadout Builder', text: 'Equip a kit, compare bag capacity and budget for missing gear.', keywords: 'gear kit equipment armor bag pouch shopping list loadout builder', aliases: ['gear budget','starter kit'] },
  { href: '/tools/loot-calculator', name: 'Loot Calculator', text: 'Add items and quantities to estimate their combined listed value.', keywords: 'loot value estimate price inventory' },
  { href: '/tools/sale-calculator', name: 'Sale Calculator', text: 'Calculate reference income for goods and cargo at your Notoriety level.', keywords: 'sell selling price estimate' },
  { href: '/tools/weapon-compare', name: 'Weapon Comparison', text: 'Compare listed attributes for two to four weapons.', keywords: 'weapon equipment gear compare' },
  { href: '/tools/inventory/', name: 'Inventory & Trunk Planner', text: 'Check what fits in a bag or vehicle trunk.', keywords: 'bag backpack inventory packing planner', aliases: ['bag', 'backpack', 'inventory', 'pack your bag'] },
  { href: '/tools/vehicle-calculator/', name: 'Vehicle Budget Planner', text: 'Price a car, fit upgrades and calculate trunk space.', keywords: 'vehicle budget car purchase parts trunk garage', aliases: ['car calculator','vehicle calculator'] },
  { href: '/production/', name: 'Production Planner', text: 'Plan crafting materials, grow room harvests and chemical lab cycles.', keywords: 'craft recipe production resources farm grow room chemical lab materials calculator', aliases: ['farm calculator','lab calculator','crafting calculator','resource planner'] },
  { href: '/research/', name: 'Shipments Research Tree', text: 'Find Shipment prerequisites, calculate research cash and save your unlock plan.', keywords: 'shipments research planner skill tree tech tree lenny larry unlock', aliases: ['shipment planner', 'research tree'] },
  { href: '/servers', name: 'Servers & Wipe Timer', text: 'Find your State ID, calculate its Federal Raid and save a local timer or calendar reminder.', keywords: 'server reset countdown lifetime region' },
];

export const guides = [
  ...guideCatalog.articles.map(guide => ({href: guide.href, name: guide.title, text: guide.summary, tag: guideCatalog.categories.find(c=>c.id===guide.category)!.label.toUpperCase(), keywords: guide.slug.replaceAll('-',' ') + ' ' + guide.category + ' ' + (guide.keywords ?? '') + (guide.slug==='error-codes'?' E0403 E-0403 EAC Steam':'')})),
  { href: '/faq', name: 'Frequently Asked Questions', text: 'Find answers about the game, site and available data.', tag: 'BASICS', keywords: 'faq help common questions' },
  { href: '/glossary', name: 'Glossary', text: 'Look up terms you may see in the game or its guides.', tag: 'REFERENCE', keywords: 'definitions terminology fence federal raid notoriety' },
];
