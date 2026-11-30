import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {dashboardContext,moduleInfo,readDashboard,exportDashboard,parseDashboardBackup,mergeDashboard,writeDashboard,savedPlans,planReference,activeDailyStreak,cleanModule,dashboardSetup} from '../src/lib/dashboard-model.mjs';
import {dashboardFixture} from '../src/lib/dashboard-fixture.mjs';
import {rememberView,HISTORY_KEY} from '../src/lib/recent-history.mjs';
const json=name=>JSON.parse(fs.readFileSync(new URL('../src/data/'+name+'.json',import.meta.url),'utf8'));
const game=json('tool-game-data'),maps=json('maps'),places=json('map-places'),points=json('map-points-published');
const ctx=dashboardContext({items:game.items,weapons:game.weapons,favorites:[...new Set([...game.items.map(i=>i.id),...json('items').map(i=>i.id)])].map(id=>({id})),maps,locations:places.filter(p=>p.profile),references:[...places.map(p=>({key:`${p.mapId}:place:${p.id}`})),...points.map(p=>({key:`${p.mapId}:point:${p.id}`}))],containerIds:game.containers.map(c=>c.id),armorIds:game.armor.map(a=>a.id)});
const memory=()=>{const values=new Map();return {getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k),values};};
const fixture=()=>dashboardFixture(ctx,Date.UTC(2026,10,30,12));
test('empty state reads every owned module without writing; corrupt records remain distinct from empty',()=>{
 const store=memory(),empty=readDashboard(store,ctx);assert.equal(store.values.size,0);assert.equal(savedPlans(empty).length,0);assert.deepEqual(empty.errors,{});
 store.setItem('rr_favorites','bad json');store.setItem('rr_wipe_servers','[{}]');const bad=readDashboard(store,ctx);assert.equal(bad.data.favorites,null);assert.ok(bad.errors.servers);assert.equal(store.getItem('rr_favorites'),'bad json');assert.throws(()=>exportDashboard(bad));
});
test('all populated modules round trip through a real validated backup, including the selected timer',()=>{
 const store=memory();writeDashboard(store,fixture(),ctx);assert.equal(store.getItem('rr_wipe_main'),'preview-state');const snapshot=readDashboard(store,ctx);assert.deepEqual(snapshot.errors,{});assert.equal(savedPlans(snapshot).length,4);assert.equal(planReference(savedPlans(snapshot)[0].plan,ctx.items).total,530128);
 const imported=parseDashboardBackup(exportDashboard(snapshot),ctx),target=memory();writeDashboard(target,mergeDashboard(readDashboard(target,ctx),imported,ctx).data,ctx);assert.deepEqual(readDashboard(target,ctx).data,snapshot.data);
});
test('merge keeps current matching IDs, favorites, map notes and daily history without adding scores',()=>{
 const store=memory(),first=fixture();writeDashboard(store,first,ctx);const incoming=fixture();incoming.inventory[0].name='A changed imported plan';incoming.favorites.push('retired-item');incoming.notes.notes[0].title='Changed elsewhere';incoming.daily={streak:2,total:8,last:'2026-11-30',done:'2026-11-30'};
 const result=mergeDashboard(readDashboard(store,ctx),incoming,ctx).data;assert.equal(result.inventory[0].name,first.inventory[0].name);assert.equal(result.notes.notes[0].title,first.notes.notes[0].title);assert.ok(result.favorites.includes('retired-item'));
 writeDashboard(store,{daily:{streak:1,total:1,last:'2026-11-29',done:'2026-11-29'}},ctx);assert.equal(mergeDashboard(readDashboard(store,ctx),incoming,ctx).data.daily.total,1);
});
test('unknown backup sections, wrong versions, oversized payloads and invalid plan data cannot write',()=>{
 for(const text of ['bad','{"kind":"other","version":1,"data":{}}','{"kind":"robrun-companion-backup","version":2,"data":{}}','{"kind":"robrun-companion-backup","version":1,"data":{"arbitrary-key":[]}}',' '.repeat(2097153)])assert.throws(()=>parseDashboardBackup(text,ctx));
 const invalid=fixture();invalid.sale[0].plan.entries[0].qty=0;assert.throws(()=>parseDashboardBackup(JSON.stringify({kind:'robrun-companion-backup',version:1,data:invalid}),ctx));
 const unknown=fixture();unknown.loot[0].plan.entries[0].id='unknown';assert.throws(()=>writeDashboard(memory(),unknown,ctx));
});
test('transaction validates all sections first and rolls back already-written sections after quota failure',()=>{
 const store=memory();store.setItem('rr_favorites','["ring_7"]');store.setItem('rr_wipe_main','previous-state');const before=new Map(store.values);let calls=0;const unstable={...store,setItem(k,v){if(++calls===2)throw Error('quota');store.setItem(k,v);}};
 assert.throws(()=>writeDashboard(unstable,{favorites:['gold_bar_1'],mainState:'preview-state'},ctx),/previous records were restored/);assert.deepEqual(store.values,before);
 assert.throws(()=>writeDashboard(store,{favorites:[],servers:[{}]},ctx));assert.deepEqual(store.values,before);
});
test('an unreadable current section blocks merge and an overfull tool cannot silently drop plans',()=>{
 const store=memory();store.setItem('rr_tools_v2_sale','bad');assert.throws(()=>mergeDashboard(readDashboard(store,ctx),{sale:fixture().sale},ctx),/unreadable/);
 const row=fixture().loot[0];writeDashboard(store,{loot:Array.from({length:12},(_,i)=>({...row,id:'p'+i,name:'Plan '+i}))},ctx);
 assert.throws(()=>mergeDashboard(readDashboard(store,ctx),{loot:[row]},ctx),/12/);
});
test('imported plan names are made distinct so a later tool save cannot overwrite a different imported plan',()=>{
 const store=memory(),row=fixture().sale[0];writeDashboard(store,{sale:[row]},ctx);
 const renamed={...row,id:'another-plan'},result=mergeDashboard(readDashboard(store,ctx),{sale:[renamed]},ctx);
 assert.equal(result.data.sale.length,2);assert.equal(result.data.sale[0].name,'Fence sale');assert.equal(result.data.sale[1].name,'Fence sale (imported)');
});
test('map import rejects unknown references and invalid note coordinates; archive state survives export',()=>{
 const notes=fixture().notes;notes.notes[0].archived=true;assert.equal(cleanModule('notes',notes,ctx).notes[0].archived,true);notes.notes[0].u=2;assert.throws(()=>cleanModule('notes',notes,ctx));
 assert.throws(()=>cleanModule('places',{format:'robrun-map-progress',version:1,entries:[{mapId:'world',kind:'place',id:'no-such-place',favorite:true,explored:false}]},ctx));
});
test('recent views keep stable IDs only, deduplicate by kind, cap at 24, and preserve corrupt storage',()=>{
 const store=memory();for(let i=0;i<30;i++)rememberView(store,'item','id'+i,1000+i);rememberView(store,'item','id29',2000);const rows=JSON.parse(store.getItem(HISTORY_KEY));assert.equal(rows.length,24);assert.equal(rows[0].id,'id29');assert.equal(rows.filter(r=>r.id==='id29').length,1);
 store.setItem(HISTORY_KEY,'broken');assert.throws(()=>rememberView(store,'item','gold_bar_1'));assert.equal(store.getItem(HISTORY_KEY),'broken');
});
test('streaks expire after a missed UTC day and future or malformed dates do not fabricate progress',()=>{
 assert.equal(activeDailyStreak({last:'2026-11-29',streak:4},'2026-11-30'),4);assert.equal(activeDailyStreak({last:'2026-11-28',streak:4},'2026-11-30'),0);assert.throws(()=>cleanModule('daily',{last:'2026-02-30',total:2,streak:1},ctx));assert.throws(()=>cleanModule('daily',{total:0,streak:2},ctx));
});
test('passive or no-longer-displayable records must not remove first-visit guidance',()=>{
 const store=memory(),place=fixture().places.entries[0];
 writeDashboard(store,{history:[{kind:'item',id:'retired-id',at:1000}],daily:{total:1,streak:0},places:{format:'robrun-map-progress',version:1,entries:[{...place,favorite:false,explored:false}]}},ctx);
 const state=dashboardSetup(readDashboard(store,ctx));assert.equal(state.showGuidance,true);assert.deepEqual(state.missing,{plans:true,gear:true,maps:true});assert.equal(state.hasStoredData,true);
});
test('partial setup keeps each missing feature discoverable; populated modules do not duplicate their guide',()=>{
 const store=memory();writeDashboard(store,{favorites:['gold_bar_1'],servers:fixture().servers},ctx);
 assert.deepEqual(dashboardSetup(readDashboard(store,ctx)).missing,{plans:true,gear:false,maps:true});
 writeDashboard(store,{inventory:fixture().inventory,notes:fixture().notes},ctx);assert.equal(dashboardSetup(readDashboard(store,ctx)).showGuidance,false);
});
test('an unreadable module is not called empty and does not suppress other valid setup guides',()=>{
 const store=memory();store.setItem('rr_favorites','broken');const state=dashboardSetup(readDashboard(store,ctx));assert.equal(state.missing.gear,false);assert.equal(state.missing.plans,true);assert.equal(state.missing.maps,true);assert.equal(state.showGuidance,true);
});
