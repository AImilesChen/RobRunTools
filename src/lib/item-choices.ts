import { weaponCatalog } from './weapon-catalog';
import { money } from './item-history.mjs';
import type { rankingVariants } from './ranking-variants';

type Variant = typeof rankingVariants[number];
type Weapon = typeof weaponCatalog[number];

export function variantAdvice(v:Variant) {
  const price = money(v.sellBase);
  if (v.id === 'action_camera_2_full') return 'Keep this full Epic camera for a Drill or an Epic Decoder at Lenny’s Motel. Selling it pays '+price+' at Notoriety 1.';
  if (v.id.startsWith('action_camera_')) return 'Sell this full '+capital(v.rarity)+' camera for '+price+' at Notoriety 1. Only full Epic cameras qualify for the Drill and Epic Decoder.';
  if (v.id.startsWith('picture_')) return 'Check the rarity before selling. '+(v.stack===1?'This painting needs two cells of its own.':'Up to '+v.stack+' of these paintings share two cells, worth '+money(v.stack*v.sellBase!)+' at Notoriety 1.');
  if (v.id.startsWith('cargo_manifest_')) return 'A full '+capital(v.rarity)+' sheet is worth '+money(v.sellBase!/2)+' per bag cell at Notoriety 1. Two sheets need four free cells.';
  if (v.id.startsWith('bush_drugs_')) return 'Keep one cell free for up to '+v.stack+' bags of this grade. A full stack is worth '+money(v.stack*v.sellBase!)+' at Notoriety 1.';
}
export function variantSnippet(v:Variant) {
  const price=money(v.sellBase);
  const name=capital(v.rarity)+' '+v.name;
  const opening=name+' in ROB RUN sells for '+price+' at Notoriety 1. ';
  if(v.id.startsWith('action_camera_')) return opening+(v.id==='action_camera_2_full'?'Compare the Drill and Epic Decoder trades before selling.':'See why the Drill and Epic Decoder require a full Epic camera.');
  if(v.id.startsWith('picture_')) return opening+'Compare '+v.width+' × '+v.height+' bag space, stack limits and sale totals across four rarities.';
  if(v.id.startsWith('cargo_manifest_')) return opening+'Check the value per cell and compare all three full sheets.';
  return opening+'Check the value of a full stack and estimate a harvest in the Grow Room planner.';
}
function capital(s:string){return s[0].toUpperCase()+s.slice(1)}

export function weaponChoice(w:Weapon) {
  const models=weaponCatalog.filter(v=>v.family===w.family);
  const solo=models.length===1;
  const other=solo?weaponCatalog.find(v=>v.id==='srreaper_m3')!:models[0].id===w.id?models.at(-1)!:models[0];
  const first=models[0],last=models.at(-1)!;
  const seconds=(ms:number)=>(ms/1000).toFixed(2)+' s';
  const second=models[1];
  const sameEarlyAim=second?.aimMs===first.aimMs;
  const short=solo?'The '+w.magazine+'-round magazine holds '+(w.magazine-other.magazine)+' more rounds than the '+other.name+'. Allow '+seconds(w.reloadMs)+' for a reload.':
    sameEarlyAim && w.mk<=2?'Mk1 and Mk2 both aim in '+seconds(first.aimMs)+' and hold '+first.magazine+' rounds. Mk'+last.mk+' extends full damage to '+last.range+' m and holds '+last.magazine+' rounds.':
    w.mk===1?'Mk1 delivers '+w.shot+' body damage per full hit. Mk2 cuts aim time from '+seconds(w.aimMs)+' to '+seconds(second.aimMs)+' without changing that damage.':
    w.mk===2?'Choose Mk2 over Mk1 for faster aiming ('+seconds(w.aimMs)+' vs '+seconds(first.aimMs)+'). Both hold '+w.magazine+' rounds.':
    'Mk'+w.mk+' keeps full damage out to '+w.range+' m, '+(w.range-first.range)+' m farther than Mk1. '+(w.magazine>first.magazine?'It carries '+(w.magazine-first.magazine)+' extra rounds per magazine.':'It reloads in '+seconds(w.reloadMs)+' instead of '+seconds(first.reloadMs)+'.');
  const takeaway=solo?'Only one LM 249 model is listed. The SR Reaper Mk3 is a rifle alternative for comparing range and bag space.':
    'All listed '+w.family+' models share a '+money(w.buyPrice)+' purchase reference and '+w.dps+' full-hit DPS at close range. '+
    (last.magazine>first.magazine?'At '+first.range+' m or closer, choose Mk'+last.mk+' if you need more than '+first.magazine+' rounds before reloading.':
      last.range>first.range?'At '+last.range+' m, Mk'+last.mk+' still deals full damage while Mk1 has started to lose damage.':
      'If you already own Mk1, the faster aim on Mk2 won’t increase damage per shot.');
  return {short,takeaway,other,solo,models:solo?[w,other]:models,seconds};
}
