import {toolItems,toolData} from './tool-data';
import items from '../data/items.json';
import {weaponCatalog} from './weapon-catalog';
import {buildLootRankings,rankItems,rankingPaths,rankingPageSize,rankingPageUrl} from './ranking-model.mjs';
export {rankingPaths,rankingPageSize,rankingPageUrl};
export const lootRankings=buildLootRankings(toolItems,items);
export const weaponRankings=weaponCatalog.map(w=>({...w,categoryLabel:w.classLabel,area:w.width&&w.height?w.width*w.height:null,stack:1,favoriteId:w.catalogId}));
export const rankingBoards=[
 {id:'value',label:'Item value',href:rankingPaths.value,art:'/tool-art/gold_bar_1.webp',color:'#ffcb70'},
 {id:'space',label:'Value per slot',href:rankingPaths.space,art:'/tool-art/ring_7.webp',color:'#64d9f2'},
 {id:'vehicles',label:'Vehicle rankings',href:'/rankings/vehicles/',art:'/tool-art/longhorn_van.webp',color:'#45e4c1'},
 {id:'collections',label:'Collection sets',href:'/rankings/collections/',art:'/tool-art/collection_reward_cargo_4.webp',color:'#45e4c1'},
 {id:'weapons',label:'Weapon stats',href:rankingPaths.weapons,art:'/tool-art/cb45_m1.webp',color:'#ff9c7d'},
];
export const defaultRankingState=(board:string)=>({q:'',category:'all',rarity:'all',size:'all',stackable:false,favorites:false,level:1,stackMode:'single',sort:board==='weapons'?'dps':board==='space'?'space':board==='overview'?'stack':'sale',dir:'desc',view:'table',mk:'all'});
export const initialRanking=(board:string)=>rankItems(board==='weapons'?weaponRankings:lootRankings,defaultRankingState(board),toolData.levels,[],board==='weapons');
