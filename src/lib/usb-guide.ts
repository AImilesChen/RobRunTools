import places from '../data/map-places.json';
import {itemById} from './tool-data';

// A building may contain more than one separately keyed room.
const rooms: [string, string, string, 1 | 2, string][] = [
  ['grand-hotel', 'Grand Hotel', 'vip_key_1', 2, 'Hotel Keycard'],
  ['art-gallery', 'Art Gallery', 'vip_key_6', 2, 'Gallery Keycard'],
  ['gas-station', 'Gas Station · Left', 'room_key_5', 1, 'Left Room Key'],
  ['gas-station', 'Gas Station · Right', 'room_key_6', 1, 'Right Room Key'],
  ['police-station', 'Police Station', 'vip_key_4', 2, 'Armory ID Card'],
  ['strip-club', 'Strip Club', 'room_key_13', 2, 'VIP Room Key'],
  ['reef-hotel', 'Reef Hotel', 'room_key_12', 1, 'Room Key'],
  ['sunny-beach-convenience-store', 'Convenience Store', 'room_key_11', 1, 'Room Key'],
  ['equipment-store-west', 'Equipment Store West', 'room_key_2', 1, 'Room Key'],
  ['gun-shop-west', 'Gun Shop West', 'room_key_1', 1, 'Room Key'],
  ['sunny-beach-pharmacy', 'Pharmacy', 'room_key_9', 1, 'Room Key'],
  ['north-downtown-convenience-store', 'North Convenience Store', 'room_key_10', 1, 'Room Key'],
  ['downtown-pharmacy', 'Pharmacy', 'room_key_8', 1, 'Room Key'],
  ['equipment-store-east', 'Equipment Store East', 'room_key_4', 1, 'Room Key'],
  ['gun-shop-east', 'Gun Shop East', 'room_key_3', 1, 'Room Key'],
  ['cottage-north-east', 'Cottage No. 3 · NE', 'vip_key_3', 1, 'Cottage Keycard'],
  ['cottage-south-west', 'Cottage No. 5 · SW', 'room_key_7', 2, 'Room Key'],
];

export const buildings = [...new Set(rooms.map(([slug]) => slug))].map((slug, index) => {
  const place = places.find(p => p.slug === slug && p.mapId === 'looty-bay');
  if (!place) throw new Error('Missing USB guide place ' + slug);
  return {...place, number:index+1};
});
export const areas = [...new Set(buildings.map(p=>p.district))];
export const computers = rooms.map(([slug, name, key, points, access]) => {
  const place = buildings.find(p=>p.slug===slug)!;
  const item = itemById.get(key);
  if (!item?.art || !item.rarity) throw new Error('Missing USB guide key ' + key);
  const rarity = item.rarity.charAt(0).toUpperCase() + item.rarity.slice(1);
  return {place, name, key, points, access, rarity, art:item.art};
});
