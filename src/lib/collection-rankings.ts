import type {Collection} from './collections';
import {collectionTotals, type Counts} from './collection-totals.ts';

export const sortNames = {
  gain:'Highest packing gain', crate:'Highest crate value',
  missing:'Fewest missing units', budget:'Lowest missing budget',
};
export type Sort = keyof typeof sortNames;
export const money = (n: number | null) => n === null ? 'Unknown' : '$'+n.toLocaleString('en-US');
export const gainText = (n: number | null) => n === null ? 'Unknown' : (n >= 0 ? '+' : '−')+money(Math.abs(n));

export function rankCollections(sets:Collection[], saved:Record<string, Counts> = {}) {
  return sets.map(set => {
    const totals = collectionTotals(set,saved[set.id] ?? {});
    const crate = set.reward.sale;
    return {set, totals, have:totals.need-totals.units, crate,
      gain:crate===null || totals.loose===null ? null : crate-totals.loose,
      budget:totals.unknown ? null : totals.budget, missing:totals.units};
  });
}
export type Entry = ReturnType<typeof rankCollections>[number];
export function selectRankings(rows:Entry[], mine:boolean, tier:string, query:string, sort:Sort) {
  const q=query.trim().toLowerCase();
  return rows.filter(({set,have}) => (!mine || have>0) && (tier==='All tiers'||tier===set.tier) &&
    (!q || [set.name,set.tier+' '+set.code,...set.parts.map(p=>p.name)].some(name=>name.toLowerCase().includes(q))))
    .sort((a,b)=>{
      const x=a[sort], y=b[sort];
      if (x===null) return y===null?0:1;
      if (y===null) return -1;
      return sort==='gain'||sort==='crate'?y-x:x-y;
    });
}
