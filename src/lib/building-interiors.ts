import bankUpper from '../../assets/locations/floors/looty-bay-bank-upper.png';
import bankLower from '../../assets/locations/floors/looty-bay-bank-lower.png';
import hotelLower from '../../assets/locations/floors/grand-hotel-lower.png';
import hotelUpper from '../../assets/locations/floors/grand-hotel-upper.png';

export const interiors = {
  'looty-bay-bank': {
    shortName: 'bank', firstLine: 'Looty Bay',
    intro: 'Explore the bank by level and choose the in-game tools for your visit.',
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
