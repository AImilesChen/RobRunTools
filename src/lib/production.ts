import sets from '../data/collection-sets.json' with {type:'json'};
export const modes = ['craft','farm','lab'] as const;
export type Mode = typeof modes[number];
export const labels = {craft:'Craft & resources', farm:'Grow room', lab:'Chemical lab'};
export const bench = 'cargo_exchange_workbench_1';
export const grow = 'cargo_charge_workbench_garden_bed';
export const rawCargo = 'cargo_alcohol_grade_1';
export const recipes = [
  {id:'premium', name:'Premium Cargo', output:'cargo_alcohol_grade_2', region:'Standard site', station:bench, input:rawCargo, inputQty:1, yield:1, minutes:30},
  {id:'rarity', name:'Rarity Cargo', output:'cargo_alcohol_grade_3', region:'District bonus site required', station:bench, input:rawCargo, inputQty:1, yield:1, minutes:30},
] as const;
export const reactorSeconds = [4*900,6*530,8*337];
export const freezerSlots = [4,6,8];
export const grades = ['Empty','Uncommon','Epic','Legendary'];
export const modules = ['Fan','Pump','UV lamp'];
export const bagPrice = [0,4000,6000,8000];
export const storageKey = 'rr_production_v1';
export const packingTable='collection_table';
export const packingRecipes=sets.map(s=>({id:s.reward,name:s.tier+' · '+s.name,parts:Object.entries(s.items) as [string,number][]}));
export type Prices=Record<string,{name:string;buy:number|null}>;
export const facilities = [
 {id:'workshop_building_1',name:'Workshop'},
 {id:'storage_building_1',name:'Warehouse'},
 {id:'car_garage_1',name:'Car Garage'},
 {id:bench,name:'Contraband Workbench'},
 {id:packingTable,name:'Collection Table'},
] as const;
export const targetIds = [...recipes.map(r=>r.id), ...facilities.map(f=>f.id),...packingRecipes.map(r=>r.id)] as string[];
export type Target = {id:string; qty:number};
export type Table = {slots:number[]; upgrades:boolean[]; measured:number|null};
export type Plan = {
 version:2; mode:Mode; recipe:string; target:number; owned:number; price:number|null; lanes:number;
 selected:string; targets:Target[]; researched:string[]; ownedFacilities:string[];
 inventory?:Record<string,number>;
 tables:Table[]; cadence:number; reactor:number; freezer:number; loads:number; yield:number|null; unitPrice:number|null;
};
export function newTable(occupied=false):Table {
 return {slots:Array(6).fill(occupied?1:0),upgrades:[false,false,false],measured:null};
}
export function examplePlan():Plan {
 return {version:2,mode:'craft',recipe:'premium',target:6,owned:2,price:10000,lanes:1,
 selected:'premium',targets:[{id:'premium',qty:6},{id:'rarity',qty:2}],researched:[bench],ownedFacilities:[bench],
 tables:[newTable(true)],cadence:1,reactor:1,freezer:1,loads:1,yield:null,unitPrice:null};
}
export function craftTotals(p:Plan) {
 const recipe=recipes.find(r=>r.id===p.recipe)!;
 const batches=Math.ceil(p.target/recipe.yield), required=batches*recipe.inputQty;
 const missing=Math.max(0,required-p.owned);
 return {recipe,batches,required,missing,budget:missing===0?0:p.price===null?null:missing*p.price,
 minutes:Math.ceil(batches/p.lanes)*recipe.minutes,output:batches*recipe.yield};
}
export function tableTotals(t:Table,cadence:number) {
 const count=t.slots.filter(Boolean).length;
 const base=t.slots.reduce((sum,id)=>sum+bagPrice[id],0);
 const cycle=t.measured??(t.upgrades.some(Boolean)?null:60);
 const interval=cycle===null?null:Math.ceil(cycle/cadence)*cadence;
 return {count,low:count*2,high:count*4,lowValue:base*2,highValue:base*4,cycle,interval};
}
export function labTotals(p:Plan) {
 const units=p.yield===null?null:p.yield*p.loads;
 return {minutes:reactorSeconds[p.reactor-1]*p.loads/60, capacity:freezerSlots[p.freezer-1], units,
 gross:units===0?0:units===null||p.unitPrice===null?null:units*p.unitPrice};
}
export function productionModeFor(id:string):Mode|undefined {
 if(packingRecipes.some(r=>r.id===id))return 'craft';
 if (facilities.some(f=>f.id===id) || [rawCargo,...recipes.map(r=>r.output)].includes(id)) return 'craft';
 if (id===grow || id==='narco_farm_1' || id.startsWith('bush_') || /^(fan|water_pump|uv_lamp)_\d$/.test(id)) return 'farm';
 if (/^(cargo_production_workbench_[123]|meth_lab_1|reagent_cargo|cargo_charge_workbench_lab_freezer_[123]|cargo_workbench_lab_table_1|cargo_open_workbench_lab_table_1|cargo_soft_crystal_[123])$/.test(id)) return 'lab';
}
export function productionLink(id:string, fromResearch=false, unlocked=false) {
 const mode=productionModeFor(id);
 if(!mode)return undefined;
 const query=new URLSearchParams({mode,target:id});
 if(fromResearch){query.set('from','research');query.set('unlocked',unlocked?'1':'0')}
 return '/production/?'+query;
}
export function setTarget(targets:Target[],id:string,qty:number) {
 return targets.some(t=>t.id===id)?targets.map(t=>t.id===id?{id,qty}:t):[...targets,{id,qty}];
}
export function materialTotals(p:Plan){
 const lines=p.targets.flatMap(t=>{
  const recipe=recipes.find(r=>r.id===t.id);
  return recipe?[{recipe,qty:t.qty,batches:Math.ceil(t.qty/recipe.yield)}]:[];
 });
 const required=lines.reduce((n,l)=>n+l.batches*l.recipe.inputQty,0);
 const missing=Math.max(0,required-p.owned);
 return {lines,required,missing,budget:missing===0?0:p.price===null?null:missing*p.price};
}
export function shoppingList(p:Plan, prices:Prices){
 const required=new Map<string,number>();
 const stations=new Set<string>();
 function add(id:string,qty:number){required.set(id,(required.get(id)??0)+qty)}
 for(const target of p.targets){
  const recipe=recipes.find(r=>r.id===target.id);
  const pack=packingRecipes.find(r=>r.id===target.id);
  if(recipe){add(recipe.input,Math.ceil(target.qty/recipe.yield)*recipe.inputQty);stations.add(recipe.station)}
  else if(pack){for(const [id,qty] of pack.parts)add(id,qty*target.qty);stations.add(packingTable)}
  else if(facilities.some(f=>f.id===target.id))stations.add(target.id);
 }
 for(const id of stations)add(id,1);
 return [...required].map(([id,need])=>{
  const facility=stations.has(id);
  const have=facility?Number(p.ownedFacilities.includes(id)):id===rawCargo?p.owned:p.inventory?.[id]??0;
  const missing=Math.max(0,need-have);
  const price=id===rawCargo?p.price:prices[id]?.buy??null;
  return {id,name:prices[id]?.name??id,facility,need,have,missing,price,cost:missing===0?0:price===null?null:missing*price};
 });
}
export function readPlan(raw:string):Plan {
 const p=JSON.parse(raw);
 const integer=(x:unknown,min:number,max:number)=>typeof x==='number'&&Number.isSafeInteger(x)&&x>=min&&x<=max;
 const optional=(x:unknown,min:number,max:number)=>x===null||integer(x,min,max);
 if(!p||![1,2].includes(p.version)||!modes.includes(p.mode)||!recipes.some(r=>r.id===p.recipe)
 ||!integer(p.target,1,9999)||!integer(p.owned,0,19998)||!optional(p.price,0,1000000)||!integer(p.lanes,1,3)
 ||!integer(p.cadence,1,1440)||!integer(p.reactor,1,3)||!integer(p.freezer,1,3)||!integer(p.loads,1,9999)
 ||!optional(p.yield,0,9999)||!optional(p.unitPrice,0,1000000)
 ||!Array.isArray(p.tables)||!integer(p.tables.length,1,6)||!p.tables.every((t:Table)=>t&&Array.isArray(t.slots)&&t.slots.length===6&&t.slots.every(g=>integer(g,0,3))
 &&Array.isArray(t.upgrades)&&t.upgrades.length===3&&t.upgrades.every(v=>typeof v==='boolean')&&optional(t.measured,1,1440))) throw Error('Unreadable production plan');
 if(p.version===1)return {...p,version:2,selected:p.recipe,targets:[{id:p.recipe,qty:p.target}],researched:[],ownedFacilities:[]};
 const validFlags=(values:unknown)=>Array.isArray(values)&&values.every(id=>typeof id==='string')&&new Set(values).size===values.length;
 if(!targetIds.includes(p.selected)||!Array.isArray(p.targets)||!p.targets.every((t:Target)=>t&&targetIds.includes(t.id)&&integer(t.qty,1,9999)&&(!facilities.some(f=>f.id===t.id)||t.qty===1))
 ||new Set(p.targets.map((t:Target)=>t.id)).size!==p.targets.length||!validFlags(p.researched)||!validFlags(p.ownedFacilities))throw Error('Unreadable production targets');
 if(p.inventory!==undefined&&(!p.inventory||typeof p.inventory!=='object'||Array.isArray(p.inventory)||!Object.values(p.inventory).every(v=>integer(v,0,9999999))))throw Error('Unreadable material inventory');
 return p;
}
