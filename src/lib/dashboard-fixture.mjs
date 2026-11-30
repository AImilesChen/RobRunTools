// Design preview uses an isolated store. It never seeds the visitor's localStorage.
export function dashboardFixture(ctx,now=Date.now()){
 const plan=(id,name,kind,entries,settings,age=0)=>({id,name,updated:now-age,plan:{version:2,kind,entries,settings,...(kind==='inventory'?{placements:[]}: {})}});
 const entries=[{id:'gold_bar_1',qty:4},{id:'ring_7',qty:1},{id:'cb45_m1',qty:1}];
 const bank=ctx.locations.find(p=>/bank/i.test(p.name)),gallery=ctx.locations.find(p=>/gallery/i.test(p.name));
 const notes=[bank,gallery].filter(Boolean).map((p,i)=>({id:'preview-note-'+i,mapId:p.mapId,title:i?'Gallery exit':'Bank approach',text:'Example personal note.',u:p.u,v:p.v,archived:false,mapVersion:ctx.maps.find(m=>m.id===p.mapId).version,updatedAt:new Date(now-i*60000).toISOString()}));
 notes.push({id:'preview-meeting',mapId:'world',title:'Meeting point',text:'Example personal note.',u:.5,v:.5,archived:false,mapVersion:ctx.maps.find(m=>m.id==='world').version,updatedAt:new Date(now-120000).toISOString()});
 const favoriteIds=['ring_7','action_camera_3_full','gold_bar_1','cb45_m1','rc556_m1'].filter(id=>ctx.knownFavorites.has(id));
 return {
  favorites:favoriteIds,favoriteDates:Object.fromEntries(favoriteIds.map((id,i)=>[id,new Date(now-i*60000).toISOString()])),
  inventory:[plan('preview-bag','Downtown loot run','inventory',entries,{container:'backpack_3'})],
  sale:[plan('preview-sale','Fence sale','sale',entries.slice(0,2),{level:1},60000)],
  loot:[plan('preview-loot','Weekend finds','loot',entries,{level:1},86400000)],
  weapons:[plan('preview-weapons','SMG vs assault rifle','weapons',[{id:'cb45_m1',qty:1},{id:'rc556_m1',qty:1}],{distance:30,aim:'body',armor:'none',mode:'combat'},86460000)],
  servers:[{version:2,id:'preview-state',name:'EU-042',serverId:'EU-0 42',region:'eu',source:'manual-opening',checkedAt:now,startAt:now-7*86400000+224880000,wipeAt:now+224880000,periodDays:7}],mainState:'preview-state',
  notes:{format:'robrun-map-notes',version:1,notes},
  places:{format:'robrun-map-progress',version:1,entries:[bank,gallery].filter(Boolean).map(p=>({id:p.id,mapId:p.mapId,kind:'place',favorite:true,explored:false,mapVersion:ctx.maps.find(m=>m.id===p.mapId).version}))},
  history:[{kind:'item',id:'gold_bar_1',at:now},{kind:'item',id:'cb45_m1',at:now-60000},...[bank,gallery].filter(Boolean).map((p,i)=>({kind:'location',id:p.id,at:now-(i+2)*60000}))],daily:{streak:0,total:0},recentTools:['inventory','sale','loot','weapons'],
 };
}
