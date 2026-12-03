import type {Collection} from './collections';

export type Counts = Record<string, number>;
export function collectionTotals(set: Collection, counts: Counts) {
  const rows = set.parts.map(part => {
    const have = Math.min(part.need, Math.max(0, Math.trunc(Number(counts[part.id])) || 0));
    return {...part, have, missing:part.need-have};
  });
  const missing = rows.filter(row => row.missing > 0);
  return {
    rows, missing, need:rows.reduce((sum,row) => sum+row.need,0),
    units:missing.reduce((sum,row) => sum+row.missing,0),
    budget:missing.reduce((sum,row) => sum+row.missing*(row.buy ?? 0),0),
    unknown:missing.filter(row => row.buy === null).length,
    loose:rows.every(row => row.sale !== null) ? rows.reduce((sum,row) => sum+row.need*(row.sale ?? 0),0) : null,
  };
}
