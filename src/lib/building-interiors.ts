import bankUpper from '../../assets/locations/floors/looty-bay-bank-upper.png';
import bankLower from '../../assets/locations/floors/looty-bay-bank-lower.png';
import hotelLower from '../../assets/locations/floors/grand-hotel-lower.png';
import hotelUpper from '../../assets/locations/floors/grand-hotel-upper.png';

interface VisitTarget {
  id: string;
  label: string;
  floor: string;
  description: string | { before: string; itemId: string; linkText: string; after: string };
  tools: string[];
}

export const interiors = {
  'looty-bay-bank': {
    shortName: 'bank', firstLine: 'Looty Bay',
    intro: 'Explore the bank by level and choose the in-game tools for your visit.',
    targets: [
      {id:'deposit-boxes',label:'Deposit boxes',floor:'upper',description:'Bring Deposit Box Keys for the boxes on the ground level.',tools:['deposit_box_1_cumulative']},
      {id:'main-vault',label:'Main vault',floor:'lower',description:'Bring a Drill for the main vault. Opening it triggers a city alert.',tools:['drill_1']},
      {id:'gold-vault',label:'Inner gold vault',floor:'lower',description:'Open the main vault with a Drill, then use the Bank ID Card at the inner door.',tools:['drill_1','vip_key_5']},
      {id:'large-safes',label:'Large safes',floor:'lower',description:'Bring one Mini Drill per large safe. The lower-level record lists three.',tools:['mini_drill_1']},
    ] satisfies VisitTarget[],
    floors: [
      { key: 'upper', name: 'Ground level', image: bankUpper,
        description: 'Deposit boxes and an ATM are grouped at this height in the scene data.',
        objects: [['Deposit boxes', 12], ['ATM', 1]], action: 'See deposit box tools', tool: 'deposit_box_1_cumulative' },
      { key: 'lower', name: 'Lower level', image: bankLower,
        description: 'The lower cluster includes gold stacks and three large safes.',
        objects: [['Large safes', 3], ['Gold stacks', 7]], action: 'See vault tools', tool: 'drill_1' },
    ],
    steps: [
      ['Choose an area', 'Pick your objective', 'Use the level reference to distinguish the deposit boxes from the gold and large safes.'],
      ['Check equipment', 'Match the tools', 'The drill opens the main vault. Bring the Bank ID Card for the inner gold vault. Opening the vault triggers a city alert.'],
      ['Check capacity', 'Separate the cargo', 'Gold bars use inventory cells. Bank money bags travel as cargo. Check both spaces in your plan.'],
    ],
  },
  'grand-hotel': {
    shortName: 'hotel', firstLine: 'Grand',
    intro: 'Find the jewelry displays, check the warehouse requirements and plan what to carry.',
    targets: [
      {id:'jewelry',label:'Jewelry displays',floor:'upper',description:'Four displays are recorded upstairs. Choose the jewelry you find and enter quantities to estimate its value.',tools:[]},
      {id:'warehouse',label:'Locked warehouse',floor:'lower',description:{
        before:'Use the ',itemId:'vip_key_1',linkText:'Grand Hotel Keycard',
        after:' for the warehouse, two Mini Drills for its safes, and a USB Hacking Tool for its computer.',
      },tools:['vip_key_1','mini_drill_1','usb_1_cumulative']},
      {id:'showroom',label:'Showroom car',floor:'lower',description:'The showroom car requires a Jammer. The November 13, 2026 reference lists the activity as unavailable. Check its current status in game.',tools:[]},
    ] satisfies VisitTarget[],
    floors: [
      { key: 'lower', name: 'Ground level', image: hotelLower,
        description: 'The showroom and ATM share this level with the locked warehouse. The Grand Hotel Keycard opens the warehouse.',
        objects: [['Warehouse safes', 2], ['Warehouse cabinets', 2], ['Warehouse computer', 1]], action: 'See warehouse tools', tool: 'vip_key_1' },
      { key: 'upper', name: 'Upper level', image: hotelUpper,
        description: 'The scene records four jewelry displays at this height. The items you find can vary between visits.',
        objects: [['Jewelry displays', 4]], action: 'Compare jewelry values', tool: '' },
    ],
    steps: [
      ['Choose an area', 'Find the jewelry', 'Compare the jewelry references and choose how many items you plan to carry.'],
      ['Check equipment', 'Prepare the warehouse', 'Bring the hotel keycard for the warehouse. Two Mini Drills cover the large safes. The USB tool is for the computer.'],
      ['Check the objective', 'Showroom car', 'The showroom vehicle requires a Jammer. Its availability varies between dated references. Check in game before planning this objective.'],
    ],
  },
};
export function buildingInterior(slug: string) {
  return interiors[slug as keyof typeof interiors];
}
