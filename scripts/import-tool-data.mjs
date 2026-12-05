// Import game fields from captured public reference pages. No third-party tool code is used.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {parse} from 'parse5';
const base=new URL('../',import.meta.url), raw=new URL('raw-data/tools/',base);
const children=n=>n.childNodes||[];
const attr=(n,k)=>n.attrs?.find(a=>a.name===k)?.value;
const text=n=>n.nodeName==='#text'?n.value:children(n).map(text).join('');
const all=(n,p)=>[...(p(n)?[n]:[]),...children(n).flatMap(c=>all(c,p))];
const direct=(n,tag)=>children(n).filter(c=>c.tagName===tag);
async function doc(name){return parse(await readFile(new URL(name+'.html',raw),'utf8'));}
function value(n){
 const dl=children(n).find(c=>c.tagName==='dl');
 if(dl)return Object.fromEntries(direct(dl,'div').map(d=>[text(direct(d,'dt')[0]).trim(),value(direct(d,'dd')[0])]));
 const ref=all(n,c=>c.tagName==='a'&&attr(c,'class')?.includes('ref'))[0];
 if(ref)return decodeURIComponent((attr(ref,'href')||'').split('#')[1]||text(ref).trim());
 const v=attr(n,'data-v')??text(n).trim();
 if(v==='✓')return true;if(v==='×')return false;if(!v||v==='—'||/^\[\d+\]$/.test(v))return null;
 const num=Number(v.replaceAll(',',''));return Number.isFinite(num)?num:v;
}
async function table(name){
 const tree=await doc(name),table=all(tree,n=>n.tagName==='table')[0];
 const heads=all(table,n=>n.tagName==='thead').flatMap(n=>all(n,c=>c.tagName==='th')).map(n=>text(n).trim());
 return all(table,n=>n.tagName==='tbody').flatMap(n=>direct(n,'tr')).map(row=>{
  const cells=direct(row,'td'),r={id:attr(row,'id')};
  r.label=text(all(cells[0],n=>attr(n,'class')==='sub')[0]||{childNodes:[]}).trim()||r.id.replaceAll('_',' ');
  cells.forEach((c,i)=>{if(i&&heads[i]!=='More fields')r[heads[i]]=value(c);});
  const more=cells[heads.indexOf('More fields')];if(more){const dl=all(more,n=>n.tagName==='dl')[0];if(dl)for(const div of direct(dl,'div'))r[text(direct(div,'dt')[0]).trim()]=value(direct(div,'dd')[0]);}
  return r;
 });
}
const jsonScript=(d,id)=>JSON.parse(text(all(d,n=>n.tagName==='script'&&attr(n,'id')===id)[0]));
const tables={};for(const n of ['items','inventoryItemSellPriceModifiers','robberAuthorityLevels','armorDescriptions','weaponShotPatternDescriptions','carTrunkDescriptions','cargos','carDescriptions'])tables[n]=await table(n);
const catalog=JSON.parse(await readFile(new URL('src/data/items.json',base),'utf8'));
const icons={...JSON.parse(await readFile(new URL('assets/item-icons/sources.json',base),'utf8')),...JSON.parse(await readFile(new URL('assets/item-icons/supplemental.json',base),'utf8')),...JSON.parse(await readFile(new URL('assets/tool-icons/sources.json',base),'utf8'))};
const rawRows=[...tables.items,...tables.cargos],rawIds=new Set(rawRows.map(r=>r.id));
const labelCounts=new Map();for(const r of rawRows){const k=r.label.toLowerCase();labelCounts.set(k,(labelCounts.get(k)||0)+1);}
const catalogId=(id,name)=>{
 if(catalog.some(i=>i.id===id))return id;
 // A shared display name is never enough to merge different game variants.
 const matches=catalog.filter(i=>i.name.toLowerCase()===name?.toLowerCase());
 return labelCounts.get(name?.toLowerCase())===1&&matches.length===1&&!rawIds.has(matches[0].id)?matches[0].id:null;
};
const ivDoc=await doc('inventory'),iv=jsonScript(ivDoc,'iv-data');
const publicMetadata=new Map();for(const row of all(await doc('item-catalog'),n=>n.tagName==='tr')){
 const link=all(row,n=>n.tagName==='a'&&/\/en\/items\//.test(attr(n,'href')||''))[0];if(!link)continue;
 const id=attr(link,'href').split('/').filter(Boolean).at(-1);publicMetadata.set(id,{name:text(link).trim(),available:!text(row).includes('Placeholder (apparently unreleased)')});
}
const cmp=jsonScript(await doc('weapon-compare'),'cmp-data');
const modifiers=Object.fromEntries(tables.inventoryItemSellPriceModifiers.map(x=>[x.id,x.modifier]));
const names=Object.fromEntries(Object.entries(iv.items).map(([id,v])=>[id,v[0]]));
const weaponsById=Object.fromEntries(cmp.w.map(w=>[w.id,w]));
const items=tables.items.map(r=>{
 const meta=publicMetadata.get(r.id),w=weaponsById[r.weaponFunc],baseName=w?.n||catalog.find(i=>i.id===r.id)?.name||(meta?.name!==r.id?meta?.name:null)||names[r.id]||r.label||r.id.replaceAll('_',' ');
 const name=baseName+(r.sellPriceModifierFunc==='cumulative_not_full'?' (not full)':r.id.endsWith('_full')?' (full)':'');
 const id=catalogId(r.id,baseName)||r.id;
 const modifier=modifiers[r.sellPriceModifierFunc];
 const cash=r.sellPriceModifierFunc==='cash';
 const faceValue=r.id.startsWith('lottery_ticket_') ? r.basePrice : 1;
 const base=cash?faceValue:r.isSellAvailable&&typeof r.basePrice==='number'&&typeof modifier==='number'?Math.round(r.basePrice*modifier):null;
 return {id,sourceId:r.id,name,available:meta?.available!==false,category:r.type,rarity:String(r.rarity||'common').toLowerCase(),buyPrice:cash?null:r.basePrice,sellBase:base,sellable:r.isSellAvailable===true||cash,channel:cash?'cash':'goods',width:r.cellsSize?.countX||0,height:r.cellsSize?.countY||0,stack:r.stackSize||1,inventoryLines:r.inventoryLines||0,weaponId:r.weaponFunc||null,armorId:r.armorFunc||null,catalogId:catalogId(r.id,baseName),artId:icons[r.id]?r.id:icons[id]?id:null};
 });
// Cargo is transported separately from the personal inventory.
for(const r of tables.cargos){
 const id=catalogId(r.id)||r.id;if(items.some(x=>x.id===id))continue;
 const old=catalog.find(i=>i.id===id),name=r.label||old?.name||r.id.replaceAll('_',' ');
 items.push({id,sourceId:r.id,name,category:'Cargo',rarity:String(r.rare||old?.rarity||'common').toLowerCase(),buyPrice:null,sellBase:typeof r.exchangeCoinsReward==='number'?r.exchangeCoinsReward:null,sellable:typeof r.exchangeCoinsReward==='number',channel:'cargo',width:0,height:0,stack:1,inventoryLines:0,catalogId:old?.id||null,artId:icons[r.id]?r.id:null});
}
const containers=all(ivDoc,n=>n.tagName==='select'&&attr(n,'id')==='iv-box').flatMap(n=>all(n,c=>c.tagName==='option')).map(n=>({id:attr(n,'value')||'no-bag',name:text(n).replace(/\s*\(\d+ cells\)/,''),width:iv.line,height:Number(attr(n,'data-lines')),kind:(attr(n,'value')||'').startsWith('car:')?'trunk':'bag'}));
const weapons=cmp.w.map(w=>{const item=items.find(i=>i.weaponId===w.id);return {id:item?.id||w.id,gameId:w.id,name:w.n,type:w.cl,rarity:String(w.rar).toLowerCase(),artId:item?.artId||null,catalogId:item?.catalogId||null,buyPrice:w.price,damagePoints:w.f,headMultiplier:w.h,shotCooldownMs:w.cd,magazine:w.m,reloadMs:w.r,reloadLowerBound:/Harris|ORDR/.test(w.n),pellets:w.p,aimMs:w.ads,drawMs:w.draw,automatic:w.auto};});
const data={version:1,gameVersion:'0.7.0',build:4055,reviewed:'2026-11-28',source:'https://robrunwikijp.com/en/data/',sources:{items:'https://robrunwikijp.com/en/data/tables/inventoryItemDescriptions/',sale:'https://robrunwikijp.com/en/data/tables/robberAuthorityLevels/',weapons:'https://robrunwikijp.com/en/weapons/compare/',inventory:'https://robrunwikijp.com/en/inventory/'},modifiers,levels:tables.robberAuthorityLevels.map((r,i)=>({level:i+1,goods:r.sellLootRevenueAdditiveModifier,cargo:r.exchangeCargoRevenueAdditiveModifier})),items,weapons,armor:cmp.a.map(a=>({id:a.id,name:a.n,capacity:a.pts,resistance:a.block})),health:cmp.hp,containers};
if(new Set(items.map(i=>i.id)).size!==items.length)throw new Error('Conflicting item IDs in the tool import.');
await mkdir(new URL('src/data/',base),{recursive:true});
await writeFile(new URL('raw-data/tools/parsed-tables.json',base),JSON.stringify(tables,null,2));
await writeFile(new URL('src/data/tool-game-data.json',base),JSON.stringify(data,null,2));
console.log(JSON.stringify({items:items.length,inventoryItems:items.filter(i=>i.width&&i.height).length,weapons:weapons.length,containers:containers.length,levels:data.levels,cargoSample:tables.cargos.slice(0,2),itemSample:tables.items.slice(0,1),armor:tables.armorDescriptions.slice(0,1)},null,2));
