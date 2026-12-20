// Explicit matches against build 4055 cargo labels. Never infer a slot, NPC or
// interaction target from an equipment name. Multi-grade entries need a choice.
export const cargoLinks = new Map(Object.entries({
  bank_cargo_cashbag:'bank_cash_bag', cargo_cashbag:'cash_bag',
  cargo_drugbag:'drugs_bag_0', cargo_drugbag_1:'drugs_bag_1', cargo_drugbag_2:'drugs_bag_2',
  cargo_reagents_2:'reagents_2', reagent_cargo:'reagents_1',
  cargo_suitcase:'suitcase', cargo_suitcase_2:'suitcase_2', cargo_suitcase_3:'suitcase_3',
  valuable_cargo_1:'valuable_cargo',
}));
for(const group of ['hard_crystal','soft_crystal']){
  for(const grade of [1,2,3])cargoLinks.set('cargo_'+group+'_'+grade,group+'_'+grade);
}
