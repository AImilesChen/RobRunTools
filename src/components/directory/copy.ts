export const questions={
  valuables:[
['Where do I sell valuables in ROB RUN?','Find a Fence van on the Looty Bay map. Add the items you want to sell, check the offer and collect your cash. Packed collection crates go to the Smuggler instead.'],
['Should I sell a full USB Hacking Tool?','Keep two full Legendary USB tools if you want a Drill. You also need one full Epic Action Camera and $50,000 for the trade at Lenny’s Motel.'],
['Why is my offer higher than the card price?','The cards show the base amount for a single item. At Notoriety 5 the goods bonus reaches 50%, taking a Gold Bar from $52,000 to $78,000.']
],
  cargo:[
['Can I fit a Portable Safe in my backpack?','A Portable Safe needs a vehicle cargo slot. A trunk bag adds item cells. To carry extra cargo, check whether your car can take a cargo rack.'],
['Why does Crystalline Powder go to the Fence?','The catalog groups it with cargo, but the powder occupies a bag cell and sells as goods. Check the item’s buyer before driving to an exchange.'],
['How does Notoriety affect the sale?','Cargo bonuses rise from 0% at level 1 to 5%, 10%, 15% and 25% at levels 2–5. The listed offer is the gross amount before any costs.']
],
  vehicles:[
['Why are there 11 records but 12 models in the rankings?','The item directory includes general records such as Car. The rankings count individual models, including the rental car, three police variants and a helicopter.'],
['What do I need before buying a Royal J?','Secure a plot with a house or garage, check your access to a Tier 3 settlement and complete the research in Shipments. Then open Vehicles in the Black Market.'],
['Can I use empty trunk cells for cargo?','Trunk cells and cargo slots are separate. Choose trunk bags for ordinary items or a compatible rack for cargo, then check the new capacity in the planner.']
]
};
export const links={
  valuables:[
    ['pin','Find a Fence','/map/#types=s-fence&tab=points'],
    ['scale','Sale calculator','/tools/sale-calculator/'],
    ['book','Collection guide','/guides/collection-table/']
  ],
  cargo:[
    ['car','Vehicle planner','/tools/vehicle-calculator/'],
    ['scale','Sale calculator','/tools/sale-calculator/'],
    ['book','Safe price guide','/guides/expensive-safe-vs-portable-safe/']
  ],
  vehicles:[
    ['bars','Vehicle rankings','/rankings/vehicles/'],
    ['car','Upgrade planner','/tools/vehicle-calculator/'],
    ['box','Pack the trunk','/tools/inventory/?mode=trunk&container=car%3Alonghorn_van&cargoSlots=6']
  ]
} as const;
