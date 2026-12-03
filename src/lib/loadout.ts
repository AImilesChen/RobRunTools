export const slots = ['Primary weapon', 'Pistol', 'Armor', 'Bag', 'Pouch'] as const;
type Slot = typeof slots[number];
export type Group = Slot | 'Supplies';
export type Gear = {
  id: string; name: string; group: Group; rarity: string; buyPrice: number | null;
  art: string | null; cells: number;
};
export type Plan = {
  version: 1; fit: Partial<Record<Slot, string>>; supplies: Record<string, number>;
  owned: Record<string, number>;
};

export function equipmentGroup(category: string): Group | undefined {
  switch (category) {
    case 'Smg': case 'Shotgun': case 'AssaultRifle': return 'Primary weapon';
    case 'Handgun': return 'Pistol';
    case 'Armor': return 'Armor';
    case 'Backpack': return 'Bag';
    case 'Belt': return 'Pouch';
    case 'Medicine': case 'Ammo': case 'Grenade': case 'ArmorPlate': case 'Lockpick': case 'BoltCutter': return 'Supplies';
  }
}
export const starter = (): Plan => ({
  version: 1, fit: {Pistol: 'dp9_m1', Armor: 'vest1_m1', Bag: 'backpack_2'}, supplies: {}, owned: {}
});
const record = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
export function readPlan(input: unknown, catalog: Map<string, Gear>): Plan {
  const invalid = () => new Error('This loadout could not be read.');
  if (!record(input) || input.version !== 1 || !record(input.fit) || !record(input.supplies) || !record(input.owned)) throw invalid();
  const plan: Plan = {version: 1, fit: {}, supplies: {}, owned: {}};
  const quantities = new Map<string, number>();
  for (const [slot, id] of Object.entries(input.fit)) {
    if (!slots.includes(slot as Slot) || typeof id !== 'string' || catalog.get(id)?.group !== slot) throw invalid();
    plan.fit[slot as Slot] = id;
    quantities.set(id, 1);
  }
  for (const [id, qty] of Object.entries(input.supplies)) {
    if (catalog.get(id)?.group !== 'Supplies' || typeof qty !== 'number' || !Number.isInteger(qty) || qty < 1 || qty > 9999) throw invalid();
    plan.supplies[id] = qty;
    quantities.set(id, qty);
  }
  for (const [id, qty] of Object.entries(input.owned)) {
    if (!quantities.has(id) || typeof qty !== 'number' || !Number.isInteger(qty) || qty < 1 || qty > quantities.get(id)!) throw invalid();
    plan.owned[id] = qty;
  }
  return plan;
}
export function budget(plan: Plan, catalog: Map<string, Gear>) {
  const entries: [string, number][] = [...slots.flatMap(slot => plan.fit[slot] ? [[plan.fit[slot]!, 1] as [string, number]] : []), ...Object.entries(plan.supplies)];
  const rows = entries.map(([id, qty]) => ({item: catalog.get(id)!, qty, own: plan.owned[id] || 0}));
  let full = 0, owned = 0, missing = 0;
  for (const {item, qty, own} of rows) {
    full += (item.buyPrice ?? 0) * qty;
    owned += (item.buyPrice ?? 0) * own;
    if (item.buyPrice === null && qty > own) missing++;
  }
  return {rows, full, owned, remaining: full - owned, missing};
}
