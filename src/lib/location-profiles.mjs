// Building/access references were checked on 2026-12-01. Prices and inventory
// dimensions are resolved from tool-game-data, never copied into this content.
const wiki='https://robrunwiki.com/en/';
const jp='https://robrunwikijp.com/en/items/';
const tool=(id,label,qty,zone,note,source)=>({id,label,qty,zone,note,source:source||jp+id+'/'});
export const locationProfiles={
 'looty-bay-bank':{
  kicker:'DOWNTOWN / THE GOLD VAULT', focus:'Plan the vault. Bring the right tools.',
  description:'Find Looty Bay Bank, compare its possible loot and prepare the drill, safe tools and bank ID card for the areas you want to visit.',
  summary:'Find the vault in northern Downtown. Check the rewards, choose which doors to open and build your kit before you head out.',
  source:wiki+'buildings/city_bank/', checkedAt:'2026-12-01',
  loot:[{id:'gold_bar_1',group:'building',note:'Bank and gold-vault reference.'},{id:'gemstone_3',group:'building',note:'Listed among the building’s possible valuables.'},{id:'cash_1',group:'building',note:'Enter the number of cash units you actually plan to carry.'},{id:'bank_cash_bag',group:'locked',note:'Cargo reference behind the main vault; uses separate cargo space.'}],
  kit:[tool('drill_1','Drill',1,'Main vault','Opens the main vault. Get the tool through the current barter.'),tool('mini_drill_1','Mini Drill',3,'Large safes','One for each of the three large safes. Add these only if you plan to open the safes.'),tool('vip_key_5','Bank ID Card',1,'Inner gold vault','The gold-vault door is inside the main vault. The card does not replace the drill.'),tool('deposit_box_1_cumulative','Deposit Box Keys',1,'Deposit boxes','Bring the cumulative key item if you want to collect deposit-box progress.')],
  refills:[{id:'deposit_box_1_cumulative',points:12},{id:'tablet_1_cumulative',points:3},{id:'action_camera_1_cumulative',points:42}],
  activity:{title:'The gold-vault run',label:'GOLD VAULT',source:wiki+'robberies/bank-vault/',status:'Source-listed activity',target:'gold_bar_1',warning:'Opening the vault triggers a city alert. Choose your exit before starting.',steps:[{title:'Choose your access',text:'Prepare a drill for the main vault. Add the bank ID card for the inner gold vault, or mini drills for the large safes.',item:'drill_1'},{title:'Find the bank',text:'Use the Downtown building marker to orient yourself. The marker identifies the building area.',item:'vip_key_5'},{title:'Open your chosen areas',text:'Use the drill first. The inner gold-vault door needs its own card; the large safes use mini drills.',item:'mini_drill_1'},{title:'Plan what comes back',text:'Add the loot quantities you expect to carry, check bag space and keep bank cargo separate.',item:'bank_cash_bag'}]},
  faqs:[{q:'Do I need both a drill and a bank ID card?',a:'The drill opens the main vault. The bank ID card is for the inner gold vault, reached through the main vault. Mini drills are used on the large safes.'},{q:'Are all 32 records items I can take?',a:'No. The records include doors, deposit boxes, safes and an ATM. They describe objects in a data snapshot, not a guaranteed haul.'},{q:'Why are there 32 records but 29 map points?',a:'The directory and coordinate map are separate datasets. They have been associated at building level, not matched object by object.'}],
  guides:['cash-and-banking','where-to-sell-loot','leave-looty-bay'],
 },
 'grand-hotel':{
  kicker:'SUNNY BEACH / HOTEL & LOCKED ROOM',focus:'Jewelry first. Check the locked room.',
  description:'Find Grand Hotel in Sunny Beach, compare jewelry values, prepare its room keycard and safe tools, and check the separate showroom-car requirement.',
  summary:'Compare the hotel’s jewelry, prepare for its locked room and keep the showroom-car objective separate from a normal loot run.',
  source:wiki+'buildings/city_hotel_grand/',checkedAt:'2026-12-01',
  loot:[{id:'ring_6',group:'building',note:'Jewelry reference.'},{id:'earrings_2',group:'building',note:'Jewelry reference.'},{id:'watch_5',group:'building',note:'Jewelry reference.'},{id:'necklace_6',group:'building',note:'Jewelry reference.'},{id:'drugs_1',group:'locked',note:'Listed behind the hotel’s locked-room access.'},{id:'alcohol_box_1',group:'locked',note:'Cargo reference for the locked room.'},{id:'cash_1',group:'locked',note:'Cash units; enter your planned amount.'}],
  kit:[tool('vip_key_1','Grand Hotel Keycard',1,'Locked room','Access to the hotel’s restricted room.'),tool('mini_drill_1','Mini Drill',2,'Two large safes','One per safe inside the locked room.'),tool('usb_1_cumulative','USB Hacking Tool',1,'Computer','The source lists one computer and two cumulative points.')],
  refills:[{id:'usb_1_cumulative',points:2},{id:'tablet_1_cumulative',points:2},{id:'action_camera_1_cumulative',points:12}],
  activity:{title:'About the showroom car',label:'SEPARATE SPECIAL OBJECTIVE',source:wiki+'robberies/show-car/',status:'Source reports unavailable',target:'auto_flipper_1',warning:'The linked heist reference marks the showroom theft unavailable because the Jammer cannot be obtained. This is a dated source status, not a live server check.',steps:[{title:'Compare hotel valuables',text:'Start with the jewelry references and select your own planned quantities.',item:'ring_6'},{title:'Prepare the locked room',text:'Choose the hotel keycard. Add mini drills for the two large safes and a USB tool for the computer.',item:'vip_key_1'},{title:'Check the car separately',text:'The showroom vehicle needs a Jammer. A room keycard does not satisfy that requirement; read the source status before pursuing it.',item:'auto_flipper_1'},{title:'Check carrying space',text:'Compare the chosen valuables in the bag planner. Cargo stays outside the personal inventory grid.',item:'mini_drill_1'}]},
  faqs:[{q:'What opens the hotel’s locked room?',a:'The Grand Hotel keycard. The building reference lists two large safes, two cabinets and a computer behind that access.'},{q:'Does the room keycard let me take the showroom car?',a:'The showroom vehicle requires a Jammer. Availability reports differ by date. You can use the Grand Hotel Keycard to open the warehouse independently of the showroom objective.'},{q:'Are the jewelry prices my total payout?',a:'They are per-item base values from the tool dataset. Enter quantities and choose your Notoriety in the sale calculator to estimate a sale.'}],
  guides:['where-to-sell-loot','leave-looty-bay','gear-and-bags'],
 },
 'art-gallery':{
  kicker:'PARKSIDE / ART & SPECIAL EXHIBIT',focus:'Choose the exhibit. Match the tool.',
  description:'Find the Art Gallery in Parkside, compare art and special-exhibit values, and prepare the right keycard, safe tools or Glass Cutter.',
  summary:'Look up the gallery’s art, distinguish the vault from the special exhibit and prepare tools for the target you choose.',
  source:wiki+'buildings/city_gallery/',checkedAt:'2026-12-01',
  loot:[{id:'antique_4',group:'building',note:'Gallery sculpture reference.'},{id:'antique_2',group:'building',note:'Gallery sculpture reference.'},{id:'antique_1',group:'building',note:'Gallery sculpture reference.'},{id:'picture_tube_1',group:'building',note:'Painting reference. Values use the same dataset as our tools.'},{id:'figurine',group:'locked',note:'Restricted-room reference.'},{id:'antique_set_1',group:'locked',note:'Restricted-room reference.'},{id:'egg_faberge_1',group:'special',note:'BIG EGG #53 special exhibit; a Glass Cutter is required.'}],
  kit:[tool('vip_key_6','Art Gallery Keycard',1,'Vault','Use for the locked vault. It is separate from opening the special exhibit.'),tool('mini_drill_1','Mini Drill',2,'Two large safes','One per large safe behind the vault access.'),tool('usb_1_cumulative','USB Hacking Tool',1,'Computer','The building reference lists one computer.'),tool('glass_cutter_1','Glass Cutter',1,'BIG EGG #53 display','Consumed when taking the special exhibit. Check the current barter recipe.')],
  refills:[{id:'usb_1_cumulative',points:2},{id:'tablet_1_cumulative',points:2},{id:'action_camera_1_cumulative',points:10}],
  activity:{title:'The special exhibit',label:'BIG EGG #53',source:wiki+'robberies/museum-exhibit/',status:'Source-listed activity',target:'egg_faberge_1',warning:'The exhibit attempt triggers a city alert and uses one Glass Cutter. A gallery vault keycard is not the exhibit-opening tool.',steps:[{title:'Pick your target',text:'Choose normal art, the locked vault or the special egg exhibit. Each has different preparation.',item:'antique_4'},{title:'Get the right access',text:'For the vault, bring its keycard and optional safe tools. For the egg display, prepare a Glass Cutter.',item:'glass_cutter_1'},{title:'Find the exhibit',text:'Locate the gallery in Parkside. The special-heist reference identifies the BIG EGG #53 display.',item:'egg_faberge_1'},{title:'Plan the return',text:'Allow carrying space for the selected art and plan an exit before attempting the special exhibit.',item:'picture_tube_1'}]},
  faqs:[
   {q:'Does the vault keycard open the egg display?',a:'The Art Gallery Keycard opens the vault. To take BIG EGG #53 from the display, bring one Glass Cutter. The game consumes it during the attempt.'},
   {q:'Which tools gain progress at the gallery?',a:'The building reference lists +2 for the USB Hacking Tool, +2 for the Code Tablet and +10 for the Action Camera. Your current tool state determines how much progress you can use.'},
   {q:'Is Palmside the same place as Parkside?',a:'Both names appear in community records for the central island. Look for Parkside on the Companion city map.'},
  ],
  guides:['where-to-sell-loot','gear-and-bags','leave-looty-bay'],
 },
 'police-station':{
  kicker:'PARKSIDE / POLICE & ARMORY',focus:'Find the station. Check your access.',
  description:'Compare the Police Station Keycard and Police Armory ID Card, find the station in Parkside, and estimate the value of loot you plan to carry.',
  summary:'Find the station, distinguish its two access cards and inspect the armory references before deciding what to carry.',
  source:wiki+'buildings/city_police_station/',checkedAt:'2026-12-01',
  loot:[{id:'rc556_m3',group:'building',note:'Weapon named by the building reference; rack contents vary.'},{id:'drugs_1',group:'building',note:'Powder reference.'},{id:'cash_1',group:'building',note:'Enter the amount of cash you plan to carry.'},{id:'weaponparts_box_1',group:'locked',note:'Armory reference.'},{id:'gas_grenade_1',group:'locked',note:'Armory grenade reference.'},{id:'frag_grenade_1',group:'locked',note:'Armory grenade reference.'}],
  kit:[tool('vip_key_4','Police Armory ID Card',1,'Armory','The ID card opens the armory. The public reference links it to evidence barter.'),tool('vip_key_2','Police Station Keycard',1,'Separate locked room','This room keycard and the armory ID card are different items.')],
  refills:[{id:'usb_1_cumulative',points:2},{id:'tablet_1_cumulative',points:3},{id:'action_camera_1_cumulative',points:16}],
  activity:{title:'The armory reference',label:'ARMORY ACCESS',source:wiki+'robberies/police-arsenal/',status:'Source-listed activity',target:'vip_key_4',warning:'The armory breach alerts the city. Exact weapon-rack contents are not published; player-only weapon reports are not listed here as guaranteed rewards.',steps:[{title:'Identify the card',text:'Prepare the Police Armory ID Card for the armory. The ordinary station keycard is for a different locked room.',item:'vip_key_4'},{title:'Locate the station',text:'Find the building in Parkside on the central island. Police duty follows the prompts in your game.',item:'vip_key_2'},{title:'Inspect the armory reference',text:'Expect a city alert when the armory is breached. The source describes racks and grenades without a fixed weapon loadout.',item:'gas_grenade_1'},{title:'Compare your equipment',text:'Use the weapon database for attributes, then plan space for the items you choose to take.',item:'rc556_m3'}]},
  faqs:[
   {q:'Which card opens the police armory?',a:'Use the Police Armory ID Card for the armory. If your item is the Police Station Keycard, it opens a separate room in the station.'},
   {q:'Will I find an RC 5.56 Mk3 on every visit?',a:'The station record lists the RC 5.56 Mk3. Individual rack contents can vary, so add it to the estimate when you actually find one.'},
   {q:'Where is the Police Station in Looty Bay?',a:'Find Parkside on the central island and look northwest of the southern bridge crossing. The map marker identifies the building area.'},
   {q:'Which items gain progress at the station?',a:'The location reference lists +2 for the USB Hacking Tool, +3 for the Code Tablet and +16 for the Action Camera. Check your item’s current progress in game.'},
  ],
  guides:['roles-and-controls','gear-and-bags','leave-looty-bay'],
 },
};
export const lootGroupLabels={building:'Building reference',locked:'Locked-area reference',special:'Special objective'};
