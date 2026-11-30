import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {dashboardContext,readDashboard,writeDashboard,updateDashboardFavorites,upsertDashboardNote,upsertDashboardTimer,dashboardWorkspaceBridge} from '../src/lib/dashboard-model.mjs';
import {workspaceStorage} from '../src/lib/dashboard-workspace.mjs';
const read=name=>JSON.parse(fs.readFileSync(new URL('../src/data/'+name+'.json',import.meta.url),'utf8'));
const game=read('tool-game-data'),maps=read('maps'),places=read('map-places'),points=read('map-points-published');
const ctx=dashboardContext({items:game.items,weapons:game.weapons,favorites:game.items.map(i=>({id:i.id})),maps,references:[...places.map(p=>({key:`${p.mapId}:place:${p.id}`})),...points.map(p=>({key:`${p.mapId}:point:${p.id}`}))],containerIds:game.containers.map(c=>c.id),armorIds:game.armor.map(a=>a.id)});
const memory=()=>{const values=new Map();return {getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k),values};};
test('favorite editing merges only the intended changes and preserves concurrent and retired saves',()=>{
 const store=memory();writeDashboard(store,{favorites:['gold_bar_1','retired-id','cb45_m1'],favoriteDates:{gold_bar_1:'2026-11-29T12:00:00Z'}},ctx);
 const result=updateDashboardFavorites(readDashboard(store,ctx),['gold_bar_1'],['ring_7'],ctx,Date.UTC(2026,10,30));
 assert.deepEqual(result.favorites,['retired-id','cb45_m1','ring_7']);assert.equal(result.favoriteDates.gold_bar_1,undefined);assert.ok(result.favoriteDates.ring_7);assert.deepEqual(readDashboard(store,ctx).data.favorites,['gold_bar_1','retired-id','cb45_m1']);
 assert.throws(()=>updateDashboardFavorites(readDashboard(store,ctx),[],['not-in-catalog'],ctx));
});
test('inline notes validate coordinates and keep other maps, archive status and note IDs',()=>{
 const store=memory(),now=Date.now(),input={id:'note-test',mapId:'looty-bay',title:'Bank approach',text:'Personal note',u:.4,v:.6};
 writeDashboard(store,upsertDashboardNote(readDashboard(store,ctx),input,ctx,now),ctx);
 writeDashboard(store,upsertDashboardNote(readDashboard(store,ctx),{...input,id:'note-world',mapId:'world'},ctx,now),ctx);
 const updated=upsertDashboardNote(readDashboard(store,ctx),{...input,editing:true,title:'New title'},ctx,now+1);assert.equal(updated.notes.notes.length,2);assert.equal(updated.notes.notes.find(n=>n.id==='note-test').title,'New title');assert.equal(updated.notes.notes.find(n=>n.id==='note-world').mapId,'world');
 assert.throws(()=>upsertDashboardNote(readDashboard(store,ctx),{...input,u:NaN},ctx));assert.throws(()=>upsertDashboardNote(readDashboard(store,ctx),{...input,mapId:'unknown'},ctx));assert.throws(()=>upsertDashboardNote(readDashboard(store,ctx),{...input,id:'removed',editing:true},ctx));
});
test('inline timers use the shared seven-day engine and editing updates rather than duplicates',()=>{
 const store=memory(),now=Date.now(),input={id:'timer-test',name:'My state',region:'eu',serverId:'42',mode:'lifetime',days:1,hours:2,minutes:3};
 const added=upsertDashboardTimer(readDashboard(store,ctx),input,ctx,now);assert.equal(added.servers[0].wipeAt,now+7*86400000-(86400000+2*3600000+3*60000));assert.equal(added.mainState,'timer-test');writeDashboard(store,added,ctx);
 const edited=upsertDashboardTimer(readDashboard(store,ctx),{...input,editing:true,mode:'opening',startAt:now-3600000},ctx,now);assert.equal(edited.servers.length,1);assert.equal(edited.servers[0].startAt,now-3600000);
 for(const bad of [{days:8},{days:NaN},{region:'other'},{serverId:'invalid'}])assert.throws(()=>upsertDashboardTimer(readDashboard(store,ctx),{...input,...bad},ctx,now));
 assert.equal(upsertDashboardTimer(readDashboard(store,ctx),{...input,serverId:'US-0 42'},ctx,now).servers[0].region,'us');
});
test('a legacy custom reset keeps its original period when edited by opening time',()=>{
 const store=memory(),now=Date.now();writeDashboard(store,{servers:[{id:'custom',name:'Custom',startAt:now-1000,periodDays:3}]},ctx);
 const result=upsertDashboardTimer(readDashboard(store,ctx),{id:'custom',editing:true,name:'Custom',region:'eu',mode:'opening',startAt:now-2000},ctx,now);assert.equal(result.servers[0].periodDays,3);assert.equal(result.servers[0].wipeAt,now-2000+3*86400000);
});
test('the embedded store rejects foreign keys and invalid data before any write',()=>{
 const store=memory(),bridge=dashboardWorkspaceBridge(store,ctx);bridge.setItem('rr_favorites','["gold_bar_1"]');assert.deepEqual(readDashboard(store,ctx).data.favorites,['gold_bar_1']);assert.throws(()=>bridge.setItem('arbitrary-key','secret'));assert.throws(()=>bridge.getItem('arbitrary-key'));assert.throws(()=>bridge.setItem('rr_tools_v2_sale','[{}]'));assert.equal(store.getItem('rr_tools_v2_sale'),null);
 store.setItem('rr_favorites','broken');assert.throws(()=>bridge.setItem('rr_favorites','[]'));assert.equal(store.getItem('rr_favorites'),'broken');
});
test('embedded preview tools share only the parent memory store; ordinary tools keep using browser storage',()=>{
 const real=memory(),preview=memory();globalThis.localStorage=real;globalThis.location={search:'?embed=dashboard',origin:'https://example.test'};globalThis.window={parent:{location:{origin:'https://example.test'},__rrDashboardWorkspace:dashboardWorkspaceBridge(preview,ctx)}};
 workspaceStorage().setItem('rr_favorites','["ring_7"]');assert.equal(real.values.size,0);assert.deepEqual(readDashboard(preview,ctx).data.favorites,['ring_7']);
 window.parent={location:{origin:'https://example.test'}};assert.throws(()=>workspaceStorage().setItem('rr_favorites','[]'),/connection is unavailable/);assert.equal(real.values.size,0);
 window.parent=window;workspaceStorage().setItem('rr_favorites','["gold_bar_1"]');assert.equal(real.getItem('rr_favorites'),'["gold_bar_1"]');
 delete globalThis.window;delete globalThis.location;delete globalThis.localStorage;
});
