import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {buildWeaponCatalog,filterWeapons,toggleWeaponSelection,weaponPlan} from '../src/lib/weapon-catalog-model.mjs';
import {cleanWorkspace} from '../src/lib/workspace-state.mjs';
const data=JSON.parse(await readFile(new URL('../src/data/tool-game-data.json',import.meta.url)));
const weapons=buildWeaponCatalog(data.weapons,data.items),byId=new Map(weapons.map(w=>[w.id,w]));
test('directory uses all 46 unique stable weapon IDs, with a separate display class for LM 249',()=>{
 assert.equal(weapons.length,46);assert.equal(byId.size,46);
 assert.deepEqual(Object.fromEntries(['rifle','smg','shotgun','pistol','machine-gun'].map(c=>[c,weapons.filter(w=>w.classId===c).length])),{rifle:15,smg:15,shotgun:9,pistol:6,'machine-gun':1});
 assert.equal(byId.get('m249_m2').type,'Assault rifle');assert.equal(byId.get('m249_m2').classId,'machine-gun');
});
test('directory damage matches the existing model, counting pellets and preserving uncertain reloads',()=>{
 assert.equal(byId.get('jp7_m1').head,22);
 const shotgun=byId.get('harris500_m1');assert.equal(shotgun.body,9);assert.equal(shotgun.shot,72);assert.equal(shotgun.dps,144);assert.equal(shotgun.reloadLowerBound,true);
 assert.equal(byId.get('rc556_m1').buyPrice,32000);assert.equal(byId.get('rc556_m1').sellBase,12800);
});
test('highest Mk is selected per family before other filters, including families without Mk3',()=>{
 const latest=filterWeapons(weapons,{mk:'latest'});assert.equal(latest.length,17);
 assert.equal(latest.find(w=>w.family==='Vulture 50').mk,2);assert.equal(latest.find(w=>w.family==='LM 249').mk,2);
 assert.equal(filterWeapons(weapons,{type:'smg',mk:'latest'}).length,5);
 assert.equal(filterWeapons(weapons,{q:'RC 556 Mark 3'}).length,1);
});
test('filters intersect correctly, favorites use catalog IDs, and missing prices remain unknown and last',()=>{
 assert.equal(filterWeapons(weapons,{type:'smg'}).length,15);
 assert.deepEqual(filterWeapons(weapons,{q:'cb45',mk:'1',max:'4000'}).map(w=>w.id),['cb45_m1']);
 assert.deepEqual(filterWeapons(weapons,{favorites:true},['rc556_m1']).map(w=>w.id),['rc556_m1']);
 assert.equal(filterWeapons(weapons,{q:'nonexistent-weapon'}).length,0);
 const input=[{...weapons[0],id:'unknown',buyPrice:null},{...weapons[1],id:'known',buyPrice:0}];
 assert.equal(filterWeapons(input,{sort:'price-desc'})[1].buyPrice,null);assert.equal(filterWeapons(input,{max:'0'}).length,1);
 assert.deepEqual(filterWeapons(input,{sort:'price'}).map(w=>w.id),['known','unknown']);
});
test('shortlist enforces valid unique 2–4 plans and routes pairs versus multiple attributes',()=>{
 const valid=new Set(byId.keys()),ids=weapons.slice(0,4).map(w=>w.id);
 assert.equal(toggleWeaponSelection(ids,weapons[5].id,valid).ids.length,4);assert.match(toggleWeaponSelection(ids,weapons[5].id,valid).error,/four/);
 assert.equal(toggleWeaponSelection(ids,ids[0],valid).ids.length,3);assert.match(toggleWeaponSelection([], 'missing',valid).error,/unavailable/);
 assert.throws(()=>weaponPlan([ids[0]]));assert.throws(()=>weaponPlan([ids[0],ids[0]]));
 assert.equal(weaponPlan(ids.slice(0,2)).settings.mode,'combat');assert.equal(weaponPlan(ids).settings.mode,'stats');
 const plan=weaponPlan(ids);assert.equal(cleanWorkspace(plan,'weapons',byId,s=>s).entries.length,4);
});
