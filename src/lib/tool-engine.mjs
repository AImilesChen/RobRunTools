export const validQty=n=>Number.isSafeInteger(n)&&n>=1&&n<=1000000;
export function normalizeEntries(rows,byId){
 if(!Array.isArray(rows)||rows.length>64)throw new Error('Choose up to 64 different items.');
 const merged=new Map();
 for(const r of rows){if(!r||!byId.has(r.id)||byId.get(r.id)?.available===false||!validQty(r.qty))throw new Error('This list contains an unavailable item or invalid quantity.');const qty=(merged.get(r.id)||0)+r.qty;if(!validQty(qty))throw new Error('The combined quantity is too large.');merged.set(r.id,qty);}
 return [...merged].map(([id,qty])=>({id,qty}));
}
export function saleEstimate(entries,byId,level,levels){
 const rate=levels.find(x=>x.level===Number(level));if(!rate)throw new Error('Choose a Notoriety level from 1 to 5.');
 const channels={goods:{base:0,bonus:0,total:0},cargo:{base:0,bonus:0,total:0},cash:{base:0,bonus:0,total:0}};
 let unknown=0,cells=0;const lines=normalizeEntries(entries,byId).map(row=>{
  const item=byId.get(row.id),base=item.sellBase===null?null:item.sellBase*row.qty,bonus=base===null?null:Math.round(base*(rate[item.channel]||0));
  if(base===null)unknown+=row.qty;else{const c=channels[item.channel];c.base+=base;c.bonus+=bonus;c.total+=base+bonus;}
  const occupied=item.width&&item.height?Math.ceil(row.qty/item.stack)*item.width*item.height:0;cells+=occupied;
  return {...row,item,base,bonus,total:base===null?null:base+bonus,cells:occupied};
 });
 return {lines,channels,base:Object.values(channels).reduce((s,c)=>s+c.base,0),bonus:Object.values(channels).reduce((s,c)=>s+c.bonus,0),total:Object.values(channels).reduce((s,c)=>s+c.total,0),unknown,cells};
}
export function damageAt(weapon,distance,aim='body'){
 if(!Number.isFinite(distance)||distance<0||distance>150)throw new Error('Distance must be between 0 and 150 m.');
 const points=weapon.damagePoints;let damage=points.at(-1)[1];
 for(let i=1;i<points.length;i++){const [x,y]=points[i],[px,py]=points[i-1];if(distance<=x){damage=py+(y-py)*(distance-px)/(x-px);break;}}
 // Integer damage per pellet, after the selected headshot multiplier.
 return Math.max(0,Math.floor(damage*(aim==='head'?weapon.headMultiplier:1)+1e-9));
}
export function combatEstimate(weapon,distance,aim,armor,health=100){
 if(!armor||!Number.isFinite(armor.capacity)||!Number.isFinite(armor.resistance)||armor.resistance<0||armor.resistance>=1)throw new Error('Choose a valid target armour.');
 let hp=health,capacity=armor.capacity,shots=0;const perPellet=damageAt(weapon,distance,aim);
 if(perPellet<=0)return {seconds:Infinity,shots:Infinity,reloads:0,damage:0,lowerBound:false};
 while(hp>1e-9&&shots<10000){shots++;for(let p=0;p<weapon.pellets&&hp>1e-9;p++){
  const hit=perPellet*(capacity>0?1-armor.resistance:1),absorbed=Math.min(capacity,hit);capacity-=absorbed;hp-=hit-absorbed;
 }}
 const reloads=Math.floor((shots-1)/weapon.magazine);
 return {shots,reloads,damage:perPellet*weapon.pellets,seconds:((shots-1)*weapon.shotCooldownMs+reloads*weapon.reloadMs)/1000,lowerBound:reloads>0&&weapon.reloadLowerBound};
}
export function canPlace(item,x,y,container,placements,byId,ignoreUid){
 if(!item||item.channel==='cargo'||!item.width||!item.height||!Number.isInteger(x)||!Number.isInteger(y)||x<0||y<0||x+item.width>container.width||y+item.height>container.height)return false;
 return !placements.some(p=>{if(p.uid===ignoreUid)return false;const other=byId.get(p.id);return x<p.x+other.width&&x+item.width>p.x&&y<p.y+other.height&&y+item.height>p.y;});
}
export function packInventory(entries,byId,container,previous=[]){
 const normalized=normalizeEntries(entries,byId);const remaining=new Map(normalized.map(r=>[r.id,r.qty]));const placements=[];let serial=0;
 for(const p of previous){const item=byId.get(p.id),available=remaining.get(p.id)||0;
  if(!item||!validQty(p.qty)||p.qty>item.stack||p.qty>available||!canPlace(item,p.x,p.y,container,placements,byId))continue;
  placements.push({...p,uid:'p'+serial++});remaining.set(p.id,available-p.qty);
 }
 const left=[];
 for(const row of normalized){const item=byId.get(row.id);let qty=remaining.get(row.id);
  for(const p of placements.filter(p=>p.id===row.id&&p.qty<item.stack)){const add=Math.min(qty,item.stack-p.qty);p.qty+=add;qty-=add;}
  if(item.channel!=='cargo'&&item.width&&item.height){while(qty>0){let spot=null;for(let y=0;y<=container.height-item.height&&!spot;y++)for(let x=0;x<=container.width-item.width;x++)if(canPlace(item,x,y,container,placements,byId)){spot={x,y};break;}
   if(!spot)break;const count=Math.min(qty,item.stack);placements.push({uid:'p'+serial++,id:row.id,qty:count,...spot});qty-=count;
  }}
  if(qty)left.push({id:row.id,qty,reason:item.channel==='cargo'?'Cargo uses separate vehicle cargo slots.':!item.width||!item.height?'Inventory size unavailable.':'No free space for this shape.'});
 }
 const used=placements.reduce((s,p)=>{const i=byId.get(p.id);return s+i.width*i.height;},0);
 return {placements,left,used,free:container.width*container.height-used};
}
export function arrangedInventory(entries,byId,container){
 const modes=[(a,b)=>0,(a,b)=>(byId.get(b.id).sellBase||0)/(byId.get(b.id).width*byId.get(b.id).height||1)-(byId.get(a.id).sellBase||0)/(byId.get(a.id).width*byId.get(a.id).height||1),(a,b)=>(byId.get(b.id).width*byId.get(b.id).height)-(byId.get(a.id).width*byId.get(a.id).height)];
 const value=layout=>layout.placements.reduce((sum,p)=>sum+(byId.get(p.id).sellBase||0)*p.qty,0);
 return modes.map(sort=>packInventory([...entries].sort(sort),byId,container)).sort((a,b)=>value(b)-value(a)||a.free-b.free)[0];
}
