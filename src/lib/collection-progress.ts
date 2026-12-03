import type {Collection} from './collections';
import type {Counts} from './collection-totals';

export const progressPrefix = 'rr:collection:v1:';

export function readCounts(sets:Collection[], storage: Pick<Storage,'getItem'>) {
  const saved:Record<string, Counts> = {};
  for (const set of sets) {
    const counts:Counts = {};
    for (const part of set.parts) {
      const qty = Number(storage.getItem(progressPrefix+set.id+':'+part.id));
      if (Number.isFinite(qty) && qty >= 1) counts[part.id] = Math.min(part.need,Math.floor(qty));
    }
    saved[set.id] = counts;
  }
  return saved;
}
